"""build_ult.py - 固有スキルの大技系 (ult). 属性別・5種の上位版 + neutral(落岩/衝撃波).
S=128 の縦広め・block=1(1px 精細)。着弾は (CX, GY)。

立体パス(平面的→立体的):
 * 単一の放射グラデ球 → billow(重なり合う光陰ローブの塊)で体積を出す。奥のローブを先に(暗く)、
   手前を後に描いて遮蔽=奥行き。phase=f でフレームごとに旋回・上昇して表面が沸き立つ=3D感
 * 炎の舌は上方偏重(中央が高く・側面が短い)で「立ち上る炎」に。上部に千切れて昇る火塊
 * 氷柱は奥列(小・暗)→手前列(大・明)の二層で遠近。holy は光線を毎フレーム回転(回る立体バースト)
 * 品質パス: 順序(Bayer)dither / 発光ブルーム halo / 固体アウトライン / ドーム地面クリップ
"""
import sys, math, random, os, shutil
sys.path.insert(0, 'scripts')
from fxgen import Canvas, build, load_palette

S = 128
CX = 64
GY = 84
NF = 14
BLOCK = 1

def ext(pal, extra):
    return list(pal) + [tuple(c) for c in extra]

ROCK_L = (107, 90, 84, 255); ROCK_M = (78, 64, 58, 255); ROCK_D = (46, 38, 34, 255)
SMOKE_L = (106, 96, 104, 255); SMOKE_D = (58, 52, 60, 255)


# ---------------- fire: メテオ落下 ----------------
def fire_frame(f):
    c = Canvas(S)
    if f <= 3:  # メテオ降下(岩芯+炎殻+尾)
        t = f / 4.0
        x = int(112 - 48 * t); y = int(6 + (78 - 6) * t)
        ang = math.atan2((78 - 6), -48)
        c.tongue(x, y, ang + math.pi, 3, 30 - f * 3, 7, 5, wob=f, wamp=2.0)
        c.tongue(x, y, ang + math.pi, 3, 20 - f * 2, 4, 3, wob=f + 2, wamp=1.4)
        random.seed(f)
        for _ in range(5):
            c.disk(x - random.randint(-4, 10), y - random.randint(4, 20), 1, random.choice([2, 3, 4]))
        c.halo(x, y, 8, 15, 5)
        c.orb(x, y, 9, [6, 5, 4, 3, 2, 1], ox=-2, oy=-2)
        c.chunk(x + 1, y + 1, 2, 7, 6)
        return c
    if f == 4:  # 着弾フラッシュ = 本体より大きい白トゲ星
        c.halo(CX, GY - 4, 26, 48, 3)
        for k in range(16):
            ang = k * (2 * math.pi / 16)
            c.tongue(CX, GY - 4, ang, 8, 36, 4, 2, wob=k)
        c.disk(CX, GY - 4, 26, 2); c.disk(CX, GY - 4, 15, 1)
        return c
    if f <= 10:  # 火炎ドーム = 沸き立つ立体火球 + 立ち上る炎
        p = (f - 5) / 5.0; pe = 1 - (1 - p) ** 2
        big = int(30 + pe * 18); cy = GY - int(big * 0.5); rise = pe * 5
        c.halo(CX, cy, big * 0.95, big * 1.2, 5)                              # 発光ブルーム(薄いリム)
        c.billow(CX, cy, big, [6, 5, 4, 3, 2, 1], phase=f, lobes=7, rise=rise, spread=0.56, seed=3)
        for k in range(11):                                                   # 立ち上る舌炎(中央高・側面短)
            ang = -math.pi + k * (math.pi / 10)
            vert = 0.45 + 0.55 * abs(math.sin(ang))
            L = big * (0.72 - 0.2 * p) * vert
            bx = CX + math.cos(ang) * big * 0.32; by = cy + math.sin(ang) * big * 0.32 - rise
            c.tongue(int(bx), int(by), ang, big * 0.28, L, 4, 5, wob=k + f)   # 暗赤・太
            c.tongue(int(bx), int(by), ang, big * 0.28, L * 0.82, 3, 3, wob=k + f)  # 明・細
        random.seed(f)                                                        # 千切れて昇る火塊
        for _ in range(3):
            px = CX + random.randint(-big // 2, big // 2)
            py = cy - int(big * 0.62) - random.randint(0, 10) + (f % 2) * 2
            c.orb(px, py, random.randint(3, 6), [5, 4, 3, 2], ox=-2, oy=-2)
        hx = CX - int(big * 0.14); hy = cy - int(big * 0.18)                   # 白熱コア(最小・最輝)
        c.disk(hx, hy, max(3, int(big * 0.2)), 2); c.disk(hx, hy, max(1, int(big * 0.1)), 1)
        c.b[GY + 3:, :] = 0                                                    # ドーム化(地面下を切る)
        c.ell_ring(CX, GY, int(46 + pe * 30), int(13 + pe * 8), 4, 5)         # 地を這う衝撃波
        c.ell_ring(CX, GY, int(30 + pe * 18), int(9 + pe * 5), 3, 4)
        c.scatter(CX, GY - 8, f - 4, 20, [2, 3, 4], seed=7, spread=2.6, rise=0.7, size_seq=[1, 1, 2])
        return c
    # fade: 火の粉上昇 + 煙(立体・上昇)
    step = f - 10
    c.billow(CX, GY - 12 - step * 4, max(6, 16 - step * 4), [8, 7, 6, 4], phase=f, lobes=6,
             rise=step * 3, spread=0.7, seed=3, squash=0.6)                    # 煙塊が昇る
    c.scatter(CX, GY - 10, step + 2, 22, [2, 3, 4], seed=7, spread=2.8, rise=1.6, size_seq=[1, 1, 1])
    c.b[GY + 3:, :] = 0
    return c


# ---------------- ice: ブリザード/氷柱 ----------------
def ice_frame(f):
    c = Canvas(S)
    if f <= 2:  # 吹雪の集束 + 氷片降り
        t = f / 3.0
        c.odither(CX, GY - 20, int(28 + t * 8), int(22 + t * 6), 4, dens=0.55, falloff=True)
        c.odither(CX, GY - 20, int(18 + t * 5), int(14 + t * 4), 3, dens=0.5, falloff=True)
        for k in range(7):
            random.seed(k * 9 + f)
            x = CX - 34 + k * 11 + random.randint(-3, 3); y = int(8 + t * 42)
            c.chunk(x, y, 2, 3, 5)
        return c
    if f <= 3:  # 着地の霜リング
        c.ell_ring(CX, GY, 42, 13, 4, 3); c.ell_ring(CX, GY, 30, 9, 3, 4)
        c.odither(CX, GY - 8, 30, 18, 4, dens=0.55, falloff=True)
        return c
    if f <= 10:  # 氷柱: 奥列(小・暗)→手前列(大・明)の二層で遠近を出す
        p = (f - 4) / 6.0; pe = 1 - (1 - p) ** 2; gp = min(1, p * 1.5)
        back = [(CX - 30, 22, -7), (CX - 6, 30, -9), (CX + 18, 24, -7), (CX + 34, 17, -6)]
        for bx, h, dy in back:                                                # 奥: 小さく暗く高い位置
            c.shard(bx, GY + dy, h * gp + 4, 4, 1.0, 4, 7, 3, lean=(bx - CX) * 0.05)
        front = [(CX - 22, 36, 2), (CX - 6, 54, 3), (CX + 10, 44, 3), (CX + 26, 30, 2)]
        for bx, h, dy in front:                                               # 手前: 大きく明るく
            c.shard(bx, GY + dy, h * gp + 5, 5, 1.0, 3, 6, 2, lean=(bx - CX) * 0.05)
        c.outline(7)                                                          # 結晶の暗青アウトライン
        c.b[GY + 5:, :] = 0
        c.ell_ring(CX, GY, int(46 + pe * 22), int(13 + pe * 6), 4, 5)         # 地面リング
        c.halo(CX, GY - 20, 14, int(30 + pe * 6), 3)                          # 冷気ブルーム(上方に薄く)
        c.odither(CX, GY - 6, int(26 + pe * 6), int(10 + pe * 3), 4, dens=0.3, falloff=True)  # 足元の霜(控えめ)
        random.seed(f)                                                        # きらめき
        for _ in range(10):
            c.disk(random.randint(CX - 40, CX + 40), random.randint(GY - 54, GY - 4), 1, 1)
        return c
    # fade: 砕けて飛散
    step = f - 10
    c.ell_ring(CX, GY, 46 + step * 5, 11, 3, 5)
    c.scatter(CX, GY - 14, step, 26, [2, 3, 4], seed=9, spread=2.8, edge=6, gravity=1.1)
    return c


# ---------------- thunder: 落雷ストーム ----------------
def bolt(c, x0, y0, x1, y1, seg, val, seed, spread=3, r=1):
    random.seed(seed); x, y = x0, y0
    n = max(1, seg)
    for i in range(n):
        tx = x0 + (x1 - x0) * (i + 1) / n + random.randint(-spread, spread)
        ty = y0 + (y1 - y0) * (i + 1) / n
        c.line(int(x), int(y), int(tx), int(ty), r, val); x, y = tx, ty


def glowbolt(c, x0, y0, x1, y1, seg, seed, spread=3, dim=4, hot=1):
    bolt(c, x0, y0, x1, y1, seg, dim, seed, spread, r=2)
    bolt(c, x0, y0, x1, y1, seg, hot, seed, spread, r=1)


def thunder_frame(f):
    c = Canvas(S)
    if f <= 2:  # 雷雲の集束 + 帯電
        c.odither(CX, 14, 40 - f * 3, 13, 6, dens=0.6, falloff=True)
        c.odither(CX, 14, 26 - f * 2, 8, 5, dens=0.5, falloff=True)
        random.seed(f)
        for _ in range(4 + f * 2):
            c.disk(random.randint(CX - 34, CX + 34), random.randint(6, 26), 1, 2)
        return c
    if f == 3:  # 主雷撃 上→地 + ギザ放射閃光
        glowbolt(c, CX, 2, CX, GY, 11, seed=5, spread=6, dim=4, hot=1)
        for k in range(10):
            ang = k * (2 * math.pi / 10)
            c.tongue(CX, GY - 4, ang, 6, 22, 3, 1, wob=k)
        c.orb(CX, GY - 4, 12, [4, 3, 2, 1])
        return c
    if f <= 9:  # 着弾: 沸き立つ電球 + 電撃リング + 枝雷(発光) + 火花
        p = (f - 4) / 5.0; pe = 1 - (1 - p) ** 2
        c.ell_ring(CX, GY, int(38 + pe * 30), int(11 + pe * 8), 4, 4)
        c.ell_ring(CX, GY, int(24 + pe * 18), int(7 + pe * 5), 3, 3)
        c.halo(CX, GY - 6, 8, int(24 - p * 6), 4)
        c.billow(CX, GY - 6, int(15 - p * 4), [4, 3, 2, 1], phase=f * 1.5, lobes=5, spread=0.5, seed=2)  # 沸き立つ電球
        for k in range(6):
            ang = -math.pi + k * (math.pi / 5) - 0.25
            ex = CX + math.cos(ang) * (40 + pe * 18); ey = GY - 6 + math.sin(ang) * (24 + pe * 10)
            glowbolt(c, CX, GY - 6, int(ex), int(ey), 6, seed=f * 7 + k, spread=4,
                     dim=(5 if k % 2 else 4), hot=(1 if k % 2 else 3))
        c.b[GY + 3:, :] = 0
        c.scatter(CX, GY - 4, f - 3, 18, [1, 2, 3], seed=8, spread=3.0, rise=0.5)
        return c
    # fade: 明滅
    step = f - 9
    if step % 2 == 0:
        c.ell_ring(CX, GY, 40 + step * 4, 9, 3, 4)
        c.scatter(CX, GY - 4, step + 2, 14, [2, 3], seed=8, spread=2.8, rise=0.7)
    return c


# ---------------- dark: 呪詛の渦 ----------------
def dark_frame(f):
    c = Canvas(S)
    cy = GY - 14
    if f <= 3:  # 渦の集束(外→内へ螺旋)
        t = f / 4.0
        for k in range(16):
            ang = k * 0.72 + t * 4.2; rr = (42 - t * 26) + (k % 3) * 4
            x = CX + math.cos(ang) * rr; y = cy + math.sin(ang) * rr * 0.6
            c.disk(int(x), int(y), 2, 3 + (k % 2))
        c.disk(CX, cy, int(4 + t * 7), 4)
        return c
    if f <= 10:  # 脈動する闇塊 = 沸き立つ立体塊 + 触手 + 回転リング
        p = (f - 4) / 6.0
        big = int(28 + math.sin(p * math.pi) * 11)
        c.halo(CX, cy, big * 0.9, big * 1.2, 5)                               # 瘴気ブルーム
        c.billow(CX, cy, big, [6, 5, 4, 3, 2, 1], phase=f * 1.1, lobes=8, rise=p * 4, spread=0.55, seed=4)
        c.ell_ring(CX, cy, int(big * 1.12), int(big * 0.68), 3, 5)            # 回転リング(傾き)
        for k in range(9):
            ang = k * (2 * math.pi / 9) + p * 2.6
            c.tongue(CX, cy, ang, big * 0.5, big * 0.72, 4, 5, wob=k + f, wamp=3.6)  # 触手(暗・太)
            c.tongue(CX, cy, ang, big * 0.5, big * 0.62, 3, 3, wob=k + f, wamp=3.6)  # 触手(明・細)
        c.disk(CX, cy, max(3, int(big * 0.26)), 2); c.disk(CX, cy, max(1, int(big * 0.12)), 1)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(40 + p * 22), int(12 + p * 6), 4, 6)          # 地を這う衝撃波
        return c
    # fade: 収縮して消滅
    step = f - 10
    c.odither(CX, cy, max(4, 22 - step * 6), max(3, 16 - step * 5), 5, dens=0.55, falloff=True)
    c.disk(CX, cy, max(1, 11 - step * 4), 3)
    return c


# ---------------- holy: 天からの裁き ----------------
def holy_frame(f):
    c = Canvas(S)
    if f <= 3:  # 光柱が上空から降下
        t = f / 4.0
        top = 2; bot = int(8 + (GY - 8) * t); w = int(4 + t * 7)
        for y in range(top, bot):
            ww = max(1, int(w * (0.5 + 0.5 * (y - top) / max(1, bot - top))))
            c.disk(CX, y, ww, 2); c.disk(CX, y, max(1, ww - 3), 1)
        random.seed(f)
        for _ in range(4 + f):
            c.disk(CX + random.randint(-10, 10), random.randint(4, bot), 1, 3)
        return c
    if f == 4:  # 裁きの閃光(放射)
        c.halo(CX, GY - 6, 22, 42, 3)
        for k in range(12):
            ang = k * (2 * math.pi / 12)
            c.tongue(CX, GY - 6, ang, 10, 30, 3, 2, wob=k)
        c.disk(CX, GY - 6, 24, 2); c.disk(CX, GY - 6, 14, 1)
        return c
    if f <= 10:  # 回る立体バースト: 回転する光線 + 沸き立つ光球 + 光柱
        p = (f - 5) / 5.0; pe = 1 - (1 - p) ** 2
        ccy = GY - 16
        c.ell_ring(CX, GY, int(46 + pe * 24), int(14 + pe * 6), 4, 4)
        c.column(CX, GY, int(60 - p * 8), 8, [(1.0, 0.88, 3), (0.58, 1.0, 2), (0.26, 1.0, 1)], f=f)
        c.halo(CX, ccy, 10, 34, 3)
        nray = 12                                                            # 毎フレーム回転する光線=回る立体感
        for k in range(nray):
            ang = k * (2 * math.pi / nray) + f * 0.13
            L = 30 * (0.72 + 0.28 * pe) * (0.6 + 0.4 * (((k + f) % 3) == 0))
            c.tongue(CX, ccy, ang, 9, L, 2, 2, wob=k)
        c.billow(CX, ccy, 11, [4, 3, 2, 1], phase=f * 1.2, lobes=5, spread=0.5, seed=7)  # 沸き立つ光球
        random.seed(f)
        for _ in range(11):
            c.disk(random.randint(CX - 38, CX + 38), random.randint(GY - 58, GY - 4), 1, 1)
        c.b[GY + 4:, :] = 0
        return c
    # fade: 上昇するきらめき
    step = f - 10
    c.column(CX, GY, max(8, 42 - step * 13), 6, [(1.0, 0.8, 3), (0.4, 1.0, 2)], f=f)
    c.scatter(CX, GY - 14, step + 1, 18, [1, 2, 3], seed=4, spread=2.4, rise=1.8)
    return c


# ---------------- neutral: 落岩/衝撃波 ----------------
NEUTRAL_PAL = [
    (0, 0, 0, 0), (255, 255, 255, 255), (255, 246, 214, 255), (247, 208, 120, 255),
    ROCK_L, ROCK_M, ROCK_D, SMOKE_L, SMOKE_D, (34, 28, 26, 255),
]

def neutral_frame(f):
    c = Canvas(S)
    if f <= 3:  # 落岩(固体=暗縁)
        random.seed(1)
        offs = [(-34, 0), (-16, 8), (2, -4), (18, 6), (32, 12), (-8, 16), (12, 18)]
        for k, (ox, oy) in enumerate(offs):
            t = min(1.0, (f + 0.4) / 4.0)
            x = CX + ox; y = int((2 + oy) + (GY - 2 - oy) * t)
            sz = 3 + (k % 3)
            c.chunk(x, y, sz, 4, 6); c.chunk(x, y - 1, max(1, sz - 2), 5, 6)
        c.outline(9)
        return c
    if f == 4:  # 着弾フラッシュ + 砂塵
        c.halo(CX, GY, 16, 34, 3)
        c.disk(CX, GY, 26, 2); c.disk(CX, GY, 15, 1)
        c.odither(CX, GY - 8, 32, 16, 7, dens=0.5, falloff=True)
        return c
    if f <= 10:  # 衝撃波リング(多重) + 立体的に湧き上がる土煙 + 岩片飛散
        p = (f - 5) / 5.0; pe = 1 - (1 - p) ** 2
        dbig = int(20 + pe * 12)                                             # 湧き上がる土煙(立体billow)
        c.billow(CX, GY - int(dbig * 0.35), dbig, [9, 8, 7, 4], phase=f * 0.9, lobes=9,
                 rise=pe * 5, spread=0.72, seed=6, squash=0.5)
        c.b[GY + 3:, :] = 0
        c.ell_ring(CX, GY, int(40 + pe * 40), int(12 + pe * 10), 4, 3)
        c.ell_ring(CX, GY, int(28 + pe * 28), int(8 + pe * 7), 3, 2)
        c.ell_ring(CX, GY, int(16 + pe * 16), int(5 + pe * 4), 2, 1)
        c.scatter(CX, GY - 6, f - 4, 22, [4, 5, 6], seed=7, spread=2.8, edge=9, gravity=1.2, size_seq=[1, 1, 2])
        return c
    # fade: 土煙が晴れる
    step = f - 10
    c.ell_ring(CX, GY, 52 + step * 5, 10, 3, 3)
    c.billow(CX, GY - 10 - step * 3, max(8, 22 - step * 5), [9, 8, 7], phase=f, lobes=7,
             rise=step * 3, spread=0.7, seed=6, squash=0.55)
    c.b[GY + 3:, :] = 0
    return c


BUILDS = [
    ('fire', fire_frame, ext(load_palette('fire'), [SMOKE_L, SMOKE_D])),
    ('ice', ice_frame, ext(load_palette('ice'), [SMOKE_L, SMOKE_D])),
    ('thunder', thunder_frame, ext(load_palette('thunder'), [SMOKE_L, SMOKE_D])),
    ('dark', dark_frame, ext(load_palette('dark'), [SMOKE_L, SMOKE_D])),
    ('holy', holy_frame, ext(load_palette('holy'), [SMOKE_L, SMOKE_D])),
    ('neutral', neutral_frame, NEUTRAL_PAL),
]

ASSETS = os.path.join('..', '..', 'assets', 'effects')

def emit(name):
    src = os.path.join('out', name + '_sheet.png')
    if os.path.isdir(ASSETS):
        shutil.copy(src, os.path.join(ASSETS, name + '_sheet.png'))
        print('  emitted ->', os.path.join(ASSETS, name + '_sheet.png'))

if __name__ == '__main__':
    do_emit = '--emit' in sys.argv
    for el, fn, pal in BUILDS:
        build('ult_' + el, fn, pal, S=S, nf=NF, block=BLOCK, outdir='out', gif_ms=70)
        print('built ult_' + el)
        if do_emit:
            emit('ult_' + el)
