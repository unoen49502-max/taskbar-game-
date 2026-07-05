import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 状態異常オーバーレイ: キャラのスプライト枠(64px)に重ねる想定。フレーム内でキャラの部位に合わせて配置。
#   足元系(burn/freeze/poison)=枠下(FEET付近から立ち上る) / 体系(shock/weaken/vulnerable)=体の高さ。
# ループはすべて周期関数でシームレス。フレーム数を増やしてゆっくり動かす。位置は実機で目視調整前提。
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))
S = 64; C = 32
FEET = 58    # キャラ足元の目安(枠内y)
BODY = 36    # 体の中心の目安(枠内y)

PALS = {
    'burn':       [(0,0,0,0),(255,255,255,255),(255,240,180,255),(255,190,70,255),(255,120,40,255),(200,50,20,255),(110,24,12,255)],
    'freeze':     [(0,0,0,0),(255,255,255,255),(224,246,255,255),(150,220,255,255),(90,170,245,255),(50,110,200,255),(24,50,110,255)],
    'shock':      [(0,0,0,0),(255,255,255,255),(255,250,200,255),(255,225,90,255),(240,190,40,255),(180,130,20,255),(80,64,20,255)],
    'poison':     [(0,0,0,0),(255,255,255,255),(220,255,190,255),(150,230,110,255),(90,190,60,255),(50,130,40,255),(120,70,150,255)],
    'weaken':     [(0,0,0,0),(255,255,255,255),(220,200,240,255),(170,130,220,255),(120,70,180,255),(70,36,110,255),(34,18,54,255)],
    'vulnerable': [(0,0,0,0),(255,255,255,255),(255,210,210,255),(255,120,120,255),(240,60,60,255),(180,30,30,255),(90,16,16,255)],
}

def emit(name, fn, nf, pal, gif_ms=70, block=2):
    build(name, fn, pal, S=S, nf=nf, block=block, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f -> assets/effects/{name}_sheet.png')

# --- burn: 足元から立ち上る炎(12f・ゆっくりゆらぐ) ---
def burn(f, nf=12):
    c = Canvas(S); ph = f/nf*2*math.pi
    for i, bx in enumerate([C-11, C-4, C+4, C+11]):
        h = 12 + math.sin(ph + i*1.3)*3
        for j in range(int(h)):
            t = j/max(1, h); y = FEET - j
            x = bx + int(round(math.sin(ph*1.3 + i*2)*2.4*t))
            w = max(0, int(round(2.2*(1-t))))
            col = 5 if t < 0.2 else (4 if t < 0.45 else (3 if t < 0.72 else 2))
            c.disk(x, y, w, col)
        c.disk(bx, FEET, 1, 1)
    return c

# --- freeze: 足元の氷晶＋ゆっくり漂う冷気(12f) ---
def freeze(f, nf=12):
    c = Canvas(S); ph = f/nf*2*math.pi
    for i, bx in enumerate([C-12, C-4, C+5, C+13]):
        hgt = 7 + (i + f//3) % 4                     # ゆっくり変化
        c.shard(bx, FEET, hgt, 2, 1.0, val_face=4, val_edge=5, val_hi=2, lean=math.sin(i)*1.2)
    for k in range(3):                               # 漂う冷気
        a = ph + k*2.1
        x = int(C + math.cos(a)*13); y = int(BODY + 8 + math.sin(a*1.3)*9)
        c.disk(x, y, 0, 2 if k % 2 else 3)
    return c

# --- shock: 体に走る感電スパーク(10f・ゆっくりめのバチバチ) ---
def shock(f, nf=10):
    c = Canvas(S)
    for k in range(3):
        seed = ((f//1)*3 + k*5) % 11
        x = C - 16 + (seed % 8)*4; y = 22 + ((seed*3) % 3)*10 + k*5   # 体の中心付近に
        for j in range(4):
            nx = x + (-3 if (j + seed) % 2 else 3); ny = y + 5
            c.line(x, y, nx, ny, 0, 1 if j % 2 else 3)
            x, y = nx, ny
        c.disk(x, y, 0, 1)
    return c

# --- poison: 立ち上る毒の泡(14f・ゆっくり上昇) ---
def poison(f, nf=14):
    c = Canvas(S)
    for i in range(5):
        p = ((f/nf) + i*0.2) % 1.0
        y = FEET - int(p*34); x = C - 12 + i*6 + int(round(math.sin(p*6 + i)*2))
        if p < 0.85:
            c.disk(x, y, 1, 3); c.disk(x, y, 0, 2)
        else:
            c.disk(x-1, y, 0, 4); c.disk(x+1, y, 0, 4)
    return c

# --- weaken: 体を下降する弱体シェブロン(12f・ゆっくり) ---
def weaken(f, nf=12):
    c = Canvas(S)
    for i in range(3):
        p = ((f/nf) + i*0.34) % 1.0
        y = int(20 + p*38)                               # 体の中心〜足元を下降
        col = 5 if p > 0.7 else 4
        c.line(C-6, y, C, y+4, 0, col); c.line(C, y+4, C+6, y, 0, col)
        if p < 0.5: c.disk(C, y+1, 0, 3)
    return c

# --- vulnerable: 体を囲む赤ターゲット枠(10f・ゆっくり脈動) ---
def vulnerable(f, nf=10):
    c = Canvas(S); pulse = 0.5 + 0.5*math.sin(f/nf*2*math.pi)
    d = 15 + int(round(pulse*3)); L = 5
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx = C + sx*d; cy = BODY + sy*d
            c.line(cx, cy, cx - sx*L, cy, 0, 3); c.line(cx, cy, cx, cy - sy*L, 0, 3)
            c.disk(cx, cy, 0, 4)
    if pulse > 0.6: c.disk(C, BODY, 0, 3)
    return c

if __name__ == '__main__':
    emit('status_burn',       lambda f: burn(f, 12),       12, PALS['burn'])
    emit('status_freeze',     lambda f: freeze(f, 12),     12, PALS['freeze'])
    emit('status_shock',      lambda f: shock(f, 10),      10, PALS['shock'], gif_ms=60)
    emit('status_poison',     lambda f: poison(f, 14),     14, PALS['poison'])
    emit('status_weaken',     lambda f: weaken(f, 12),     12, PALS['weaken'])
    emit('status_vulnerable', lambda f: vulnerable(f, 10), 10, PALS['vulnerable'])
    print('DONE status overlays (64px, slower)')
