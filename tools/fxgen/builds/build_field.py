import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# フィールド設置: 地面に敷く範囲エフェクト。遠近付きの平たい円(床)＋立ち上る粒/泡/炎。ループ。
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))
S = 96; C = 48; GY = 60; RX = 40; RY = 14   # 床の楕円: 中心(C,GY) 半径(RX,RY)

PALS = {
    'field_heal':   [(0,0,0,0),(255,255,255,255),(220,255,200,255),(140,235,140,255),(70,200,90,255),(40,150,64,255),(28,96,52,255)],
    'field_slow':   [(0,0,0,0),(255,255,255,255),(224,248,255,255),(170,228,255,255),(96,190,250,255),(52,130,210,255),(30,74,150,255)],
    'field_poison': [(0,0,0,0),(255,255,255,255),(210,255,180,255),(150,225,100,255),(96,190,60,255),(120,70,160,255),(70,40,96,255)],
    'field_fire':   [(0,0,0,0),(255,255,255,255),(255,240,180,255),(255,190,70,255),(255,120,40,255),(200,55,22,255),(96,26,14,255)],
}

def emit(name, fn, nf, pal, gif_ms=75, block=2):
    build(name, fn, pal, S=S, nf=nf, block=block, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f -> assets/effects/{name}_sheet.png')

def rim(c, col, pulse):
    c.ell_ring(C, GY, RX,   RY,   1, col if pulse > 0.5 else col+1)   # 縁(脈動)
    c.ell_ring(C, GY, RX-1, RY-1, 1, col+1)

def ell_at(rr):                                          # 楕円の縦横比を保った縦半径
    return max(1, int(round(rr*RY/RX)))

# --- field_heal: 回復エリア(淡い光の池＋広がる波紋＋立ち上るプラス記号) ---
def field_heal(f, nf=10):
    c = Canvas(S); ph = f/nf*2*math.pi; pulse = 0.5 + 0.5*math.sin(ph); q = f/nf
    c.ell_ring(C, GY, int(RX*0.55), ell_at(RX*0.55), 1, 6)   # 淡い内側の池
    c.ell_ring(C, GY, int(RX*0.30), ell_at(RX*0.30), 1, 5)
    rim(c, 3, pulse)
    r0 = int(6 + q*(RX-6))                                # 外へ広がる波紋(周期でフェード)
    c.ell_ring(C, GY, r0, ell_at(r0), 1, 2 if q < 0.55 else 6)
    for k in range(3):                                   # 立ち上るプラス記号(回復の意匠)
        p = ((f/nf) + k*0.34) % 1.0
        px = C - 20 + k*20; py = GY - int(p*26)
        if p < 0.86:
            col = 2 if p < 0.5 else 3
            c.line(px-2, py, px+2, py, 0, col); c.line(px, py-2, px, py+2, 0, col)
            c.disk(px, py, 0, 1)
    return c

# --- field_slow: 氷原(凍った床の質感＋亀裂＋氷晶＋きらめき。完全周期ループ) ---
def field_slow(f, nf=12):
    c = Canvas(S); ph = f/nf*2*math.pi; pulse = 0.5 + 0.5*math.sin(ph)
    c.dither(C, GY, RX-2, RY-1, 5, seed=3,  dens=0.30)   # 凍った床(氷面の質感)
    c.dither(C, GY, RX-6, RY-2, 4, seed=12, dens=0.24)
    c.dither(C, GY, int(RX*0.5), ell_at(RX*0.5), 3, seed=21, dens=0.18)  # 中央の艶
    rim(c, 3, pulse)
    for a in (0.6, 2.1, 3.7, 5.2):                       # 放射状の亀裂(静的＝凍結)
        ex = int(C + math.cos(a)*RX*0.9); ey = int(GY + math.sin(a)*RY*0.9)
        c.line(C, GY, ex, ey, 0, 6)                      # 暗い亀裂線
        mx = int(C + math.cos(a)*RX*0.55); my = int(GY + math.sin(a)*RY*0.55)
        c.line(mx, my, int(mx + math.cos(a+0.6)*7), int(my + math.sin(a+0.6)*3), 0, 6)
    for (cx, cy, hgt) in [(C-24, GY+2, 6), (C-6, GY+3, 5), (C+12, GY-1, 7), (C+26, GY+2, 6)]:
        c.shard(cx, cy, hgt, 2, 1.0, val_face=3, val_edge=4, val_hi=1)   # せり上がる氷晶
    for k in range(6):                                   # 中央の雪結晶(π周期回転=シームレス)
        a = ph*0.5 + k*math.pi/3
        c.line(C, GY, int(C + math.cos(a)*7), int(GY + math.sin(a)*3), 0, 2)
    c.disk(C, GY, 0, 1)
    for k in range(4):                                   # 霜のきらめき(周期明滅)
        tw = 0.5 + 0.5*math.sin(ph*2 + k*1.6)
        if tw > 0.62:
            gx = int(C + math.cos(k*1.6)*RX*0.62); gy = int(GY + math.sin(k*1.6)*RY*0.55)
            c.disk(gx, gy, 0, 1)
    return c

# --- field_poison: 毒沼(中空の泡が大小で沸き立つ) ---
def field_poison(f, nf=12):
    c = Canvas(S); ph = f/nf*2*math.pi; pulse = 0.5 + 0.5*math.sin(ph)
    c.ell_ring(C, GY, RX-4, RY-2, 1, 6)                  # 淡い沼面
    rim(c, 4, pulse)
    for i in range(5):                                   # 中空の泡(意匠がはっきり)
        p = ((f/nf) + i*0.2) % 1.0
        bx = C - 28 + i*14 + int(round(math.sin(p*3+i)*2)); by = GY - int(p*24)
        if p < 0.72:
            sz = 1 if i % 2 == 0 else 0
            c.disk(bx, by, sz+1, 3)                      # 泡の外郭(緑)
            if sz >= 1: c.disk(bx, by, sz-1, 6)          # 中は空洞(暗)
            c.disk(bx-1, by-1, 0, 1)                     # ハイライト
        elif p < 0.85:                                   # 弾ける
            for (dx, dy) in ((-2,0),(2,0),(0,-2)): c.disk(bx+dx, by+dy, 0, 4)
    return c

# --- field_fire: 火の地帯(残り火の床＋踊る炎) ※以前の版に復帰 ---
def field_fire(f, nf=10):
    c = Canvas(S); ph = f/nf*2*math.pi; pulse = 0.5 + 0.5*math.sin(ph)
    c.dither(C, GY, RX-2, RY-1, 6, seed=7,  dens=0.20)   # 残り火の床(暗)
    c.dither(C, GY, RX-7, RY-2, 5, seed=16, dens=0.16)
    rim(c, 4, pulse)
    for i, bx in enumerate([C-30, C-21, C-12, C-3, C+6, C+15, C+24, C+31]):        # 踊る炎
        h = 12 + math.sin(ph + i*1.0)*4
        for j in range(int(h)):
            t = j/max(1, h); y = GY - j
            x = bx + int(round(math.sin(ph*1.4 + i*2)*2.2*t))
            w = max(0, int(round(1.4*(1-t))))
            col = 5 if t < 0.2 else (4 if t < 0.5 else (3 if t < 0.75 else 2))
            c.disk(x, y, w, col)
        c.disk(bx, GY, 0, 1)
    return c

if __name__ == '__main__':
    emit('field_heal',   lambda f: field_heal(f, 10),   10, PALS['field_heal'],   block=1)
    emit('field_slow',   lambda f: field_slow(f, 12),   12, PALS['field_slow'],   block=1)
    emit('field_poison', lambda f: field_poison(f, 12), 12, PALS['field_poison'], block=1)
    emit('field_fire',   lambda f: field_fire(f, 10),   10, PALS['field_fire'],   block=1)
    print('DONE field effects')
