import sys, math, os, shutil, random
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# フィールド設置(リメイク版v2): 「平たい床の範囲技」という共通則だけ守り、モチーフはタイプ別に差別化。
#   fire   = 溶岩プール(質感クラスト＋回転する溶融スポット＋広がる熱波＋火の粉)
#   heal   = 回転する魔法陣(ルーン環2重＋広がる癒しの波＋立ち上る＋記号)
#   slow   = 氷結面(放射クラック＋縁の氷晶＋回転する雪結晶＋霜のきらめき)
#   poison = 毒沼(不規則な縁＋大きな泡の膨張/破裂＋立ち上るガス)
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))
S = 96; C = 48; GY = 58; RX = 40; RY = 15
NF = 16
ASPECT = RY / RX  # 楕円の縦横比(平置きの遠近)

PALS = {
    'field_fire':   [(0,0,0,0),(255,255,255,255),(255,241,182,255),(255,196,74,255),(250,120,40,255),(190,52,26,255),(92,24,14,255)],
    'field_heal':   [(0,0,0,0),(255,255,255,255),(226,255,208,255),(150,242,150,255),(74,206,98,255),(42,150,66,255),(24,90,50,255)],
    'field_slow':   [(0,0,0,0),(255,255,255,255),(236,252,255,255),(180,232,255,255),(110,196,250,255),(58,132,210,255),(30,74,140,255)],
    'field_poison': [(0,0,0,0),(255,255,255,255),(214,255,168,255),(150,232,96,255),(104,198,64,255),(122,74,166,255),(66,38,98,255)],
}

def ry_of(rr): return max(1, int(round(rr * ASPECT)))
# 平置き楕円上の点(遠近でy方向を圧縮)
def pt(a, r): return (int(round(C + math.cos(a) * r)), int(round(GY + math.sin(a) * r * ASPECT)))
def oval_fill(c, rx, val): c.odither(C, GY, rx, ry_of(rx), val, dens=1.0)

def rim(c, pulse, colHi, colLo, wobble=0):
    c.ell_ring(C, GY, RX - 1, RY - 1, 1, colLo)                 # 内側の陰(立体)
    c.ell_ring(C, GY, RX, RY, 1, colHi if pulse > 0.5 else colHi + 1)
    if wobble:                                                 # 縁を凸凹に(毒沼など)
        random.seed(71)
        for k in range(14):
            a = k * (2 * math.pi / 14); rr = RX + random.choice([-1, 0, 1, 2])
            x, y = pt(a, rr); c.disk(x, y, 0, colHi if (k % 2) else colLo)

def edge_sparks(c, ph, col=1, col2=2, n=8):                    # 縁を巡る輝点(回転)
    for k in range(n):
        a = k * (2 * math.pi / n) + ph * 0.6
        tw = 0.5 + 0.5 * math.sin(ph * 1.5 + k * 1.3)
        if tw > 0.52:
            x, y = pt(a, RX); c.disk(x, y, 0, col if tw > 0.82 else col2)

def ripples(c, q, cols, count=2, r0=6):                        # 中心から広がる波紋(ループ)
    for r in range(count):
        p = (q + r / count) % 1.0
        rr = int(r0 + p * (RX - r0))
        col = cols[0] if p < 0.55 else (cols[1] if p < 0.8 else cols[2])
        if p < 0.92: c.ell_ring(C, GY, rr, ry_of(rr), 1, col)

# ============================ FIRE ============================
def field_fire(f):
    c = Canvas(S); q = f / NF; ph = q * 2 * math.pi; pulse = 0.5 + 0.5 * math.sin(ph)
    oval_fill(c, RX, 6)
    c.dither(C, GY, RX - 1, RY - 1, 5, seed=7,  dens=0.36)
    c.dither(C, GY, RX - 2, RY - 1, 4, seed=15, dens=0.12)
    cr = RX * 0.58; c.odither(C, GY, cr, ry_of(cr), 4, dens=1.0)
    c.dither(C, GY, cr - 1, ry_of(cr) - 1, 5, seed=23, dens=0.30)
    c.dither(C, GY, cr - 2, ry_of(cr) - 1, 3, seed=31, dens=0.14)
    ripples(c, q, (3, 2, 6))                                    # 広がる熱波
    for k in range(4):                                         # 回転する溶融スポット
        a = ph + k * math.pi / 2
        x, y = pt(a, RX * 0.44); c.disk(x, y, 1, 3); c.disk(x, y, 0, 2)
        xt, yt = pt(a + 0.5, RX * 0.44); c.disk(xt, yt, 0, 4)  # 尾
    hr = int(RX * 0.74); c.ell_ring(C, GY, hr, ry_of(hr), 2, 3); c.ell_ring(C, GY, hr - 1, ry_of(hr) - 1, 1, 2 if pulse > 0.45 else 3)
    rim(c, pulse, 3, 5); edge_sparks(c, ph)
    random.seed(99)                                            # 火の粉(への字/点)
    for k in range(15):
        bx = C - RX + random.random() * 2 * RX; sp = 0.7 + random.random() * 0.6; off = random.random()
        p = (q * sp + off) % 1.0
        if p > 0.93 or p < 0.04: continue
        ex = int(bx + math.sin(p * 6 + k) * 2); ey = int(GY - RY * 0.4 - p * 48)
        col = 2 if p < 0.4 else (3 if p < 0.78 else 4)
        if k % 3 == 0:
            c.disk(ex - 1, ey + 1, 0, col); c.disk(ex + 1, ey + 1, 0, col); c.disk(ex, ey, 0, 2 if p < 0.5 else col)
        else:
            c.disk(ex, ey, 0, col)
            if p < 0.28: c.disk(ex, ey, 1, col)
    return c

# ============================ HEAL (回転する魔法陣) ============================
def field_heal(f):
    c = Canvas(S); q = f / NF; ph = q * 2 * math.pi; pulse = 0.5 + 0.5 * math.sin(ph)
    oval_fill(c, RX, 5)                                        # 淡い光の床(暗すぎない)
    c.dither(C, GY, RX - 1, RY - 1, 4, seed=9, dens=0.5)
    c.odither(C, GY, RX * 0.5, ry_of(RX * 0.5), 4, dens=1.0)
    c.dither(C, GY, RX * 0.5, ry_of(RX * 0.5), 3, seed=4, dens=0.35)
    ripples(c, q, (2, 3, 6), count=2)                          # 広がる癒しの波
    # 二重ルーン環(逆回転) + 各ノードに＋記号
    for (rr, rot, teeth, col) in [(RX * 0.82, 1.0, 12, 3), (RX * 0.56, -1.4, 8, 2)]:
        for k in range(teeth):
            a = ph * rot + k * (2 * math.pi / teeth)
            x, y = pt(a, rr)
            xi, yi = pt(a, rr - 3)
            c.line(x, y, xi, yi, 0, col)                       # 放射のルーン刻み
            if k % 2 == 0: c.disk(x, y, 0, 1)
    c.ell_ring(C, GY, int(RX * 0.82), ry_of(RX * 0.82), 1, 3)
    rim(c, pulse, 3, 6); edge_sparks(c, ph, col=1, col2=2)
    c.disk(C, GY, 1, 2); c.disk(C, GY, 0, 1)                   # 中心のコア
    random.seed(42)                                           # 立ち上る＋記号
    for k in range(7):
        bx = C - RX + random.random() * 2 * RX; sp = 0.6 + random.random() * 0.5; off = random.random()
        p = (q * sp + off) % 1.0
        if p > 0.9 or p < 0.05: continue
        px = int(bx); py = int(GY - RY * 0.4 - p * 42); col = 2 if p < 0.5 else 3
        c.line(px - 1, py, px + 1, py, 0, col); c.line(px, py - 1, px, py + 1, 0, col)
        if p < 0.4: c.disk(px, py, 0, 1)
    return c

# ============================ SLOW (氷結面) ============================
def field_slow(f):
    c = Canvas(S); q = f / NF; ph = q * 2 * math.pi; pulse = 0.5 + 0.5 * math.sin(ph)
    oval_fill(c, RX, 5)                                        # 凍った床
    c.dither(C, GY, RX - 1, RY - 1, 4, seed=3,  dens=0.42)     # 氷面の質感
    c.dither(C, GY, RX - 5, RY - 2, 3, seed=12, dens=0.30)
    c.odither(C, GY, RX * 0.5, ry_of(RX * 0.5), 3, dens=0.7, falloff=True)  # 中央の艶
    for a in (0.5, 1.7, 2.9, 4.0, 5.2):                       # 放射クラック(静的=凍結)
        x, y = pt(a, RX * 0.92); c.line(C, GY, x, y, 0, 6)
        mx, my = pt(a, RX * 0.5); bx, by = pt(a + 0.5, RX * 0.78)
        c.line(mx, my, bx, by, 0, 6)
    rim(c, pulse, 2, 6)
    for k in range(9):                                        # 縁に立つ氷晶
        a = k * (2 * math.pi / 9) + 0.2
        bx, by = pt(a, RX * 0.98)
        c.shard(bx, by + 2, 6 + (k % 3), 2, 1.0, val_face=3, val_edge=4, val_hi=1)
    for k in range(6):                                        # 回転する雪結晶(中央)
        a = ph * 0.5 + k * math.pi / 3
        x, y = pt(a, 8); c.line(C, GY, x, y, 0, 2)
        bx, by = pt(a, 6); ex, ey = pt(a + 0.5, 3)
        c.line(bx, by, bx + (ex - C) // 3, by + (ey - GY) // 3, 0, 2)
    c.disk(C, GY, 0, 1)
    random.seed(7)                                            # 霜のきらめき(明滅・ほぼ静止)
    for k in range(10):
        gx = C - RX + random.random() * 2 * RX; gy = GY - RY - random.random() * 26
        tw = 0.5 + 0.5 * math.sin(ph * 2 + k * 1.7)
        if tw > 0.6: c.disk(int(gx), int(gy), 0, 1 if tw > 0.85 else 2)
    return c

# ============================ POISON (毒沼) ============================
def field_poison(f):
    c = Canvas(S); q = f / NF; ph = q * 2 * math.pi; pulse = 0.5 + 0.5 * math.sin(ph)
    oval_fill(c, RX, 6)                                        # 沼の外殻(暗紫)
    c.odither(C, GY, RX - 3, RY - 1, 4, dens=1.0)              # 緑の沼面
    c.dither(C, GY, RX - 3, RY - 1, 5, seed=19, dens=0.24)     # 淀み(紫斑)で質感
    c.dither(C, GY, RX - 5, RY - 2, 6, seed=27, dens=0.12)     # 腐った暗斑
    c.dither(C, GY, RX - 4, RY - 2, 3, seed=6,  dens=0.20)     # 明るい緑の照り
    rim(c, pulse, 5, 6, wobble=1)                              # 不規則な縁
    for k in range(3):                                        # 大きな泡(膨張→破裂)
        p = (q + k / 3.0) % 1.0
        bx = C - 24 + k * 24; by = GY + 2 - int(p * 5)
        if p < 0.58:
            r = 2 + int(p * 5)                                # 中空の泡(緑の輪＋暗い穴＋照り)
            c.disk(bx, by, r, 6); c.disk(bx, by, r, 3); c.disk(bx, by, max(0, r - 1), 6)
            c.disk(bx - 1, by - 1, 0, 1)
        elif p < 0.74:                                        # 破裂(飛沫の輪＋雫)
            rr = 4 + int((p - 0.58) * 18)
            for a in range(7):
                ang = a * (2 * math.pi / 7); dx = int(math.cos(ang) * rr); dy = int(math.sin(ang) * rr * 0.6)
                c.disk(bx + dx, by + dy, 0, 3)
    random.seed(23)                                           # 立ち上るガス(上方で拡散フェード)
    for k in range(8):
        bx = C - RX + 4 + random.random() * (2 * RX - 8); sp = 0.5 + random.random() * 0.4; off = random.random()
        p = (q * sp + off) % 1.0
        if p < 0.06 or p > 0.92: continue
        px = int(bx + math.sin(p * 4 + k) * 3); py = int(GY - RY * 0.2 - p * 34)
        if p < 0.5: c.disk(px, py, 1, 4 if k % 2 else 3)      # 泡が上がる
        else: c.disk(px, py, 1 if p < 0.78 else 0, 5)         # ガス(紫)で霧散
    return c

FUN = {'field_fire': field_fire, 'field_heal': field_heal, 'field_slow': field_slow, 'field_poison': field_poison}

def emit(name):
    build(name, FUN[name], PALS[name], S=S, nf=NF, block=1, outdir=OUT, gif_ms=70)
    if os.path.isdir(ASSETS):
        shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), os.path.join(ASSETS, name + '_sheet.png'))
    print(f'{name}: {NF}f -> assets/effects/{name}_sheet.png')

if __name__ == '__main__':
    for n in ('field_fire', 'field_heal', 'field_slow', 'field_poison'):
        emit(n)
    print('DONE field effects (remake v2)')
