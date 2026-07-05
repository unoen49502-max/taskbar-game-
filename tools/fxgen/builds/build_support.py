import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 支援・回復・バフ: 状態オーバーレイと同じくキャラ枠(64px)に重ねる想定。ループ(周期関数)。
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))
S = 64; C = 32; FEET = 58; BODY = 36

PALS = {
    'heal':     [(0,0,0,0),(255,255,255,255),(220,255,200,255),(140,235,140,255),(70,200,90,255),(40,150,64,255),(28,96,52,255)],
    'shield':   [(0,0,0,0),(255,255,255,255),(224,248,255,255),(160,225,255,255),(90,190,250,255),(50,130,210,255),(30,70,140,255)],
    'buff_atk': [(0,0,0,0),(255,255,255,255),(255,235,180,255),(255,182,84,255),(255,120,40,255),(210,60,30,255),(120,30,20,255)],
    'buff_def': [(0,0,0,0),(255,255,255,255),(220,235,255,255),(150,190,255,255),(90,140,240,255),(50,90,190,255),(28,44,110,255)],
}

def emit(name, fn, nf, pal, gif_ms=70, block=2):
    build(name, fn, pal, S=S, nf=nf, block=block, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f(block{block}) -> assets/effects/{name}_sheet.png')

# --- heal: 立ち上る緑の癒しの粒＋プラス記号(回復) ---
def heal(f, nf=10):
    c = Canvas(S)
    for i in range(5):                               # 上昇する粒
        p = ((f/nf) + i*0.2) % 1.0
        y = FEET - int(p*44); x = C - 12 + i*6 + int(round(math.sin(p*6 + i)*2))
        if p < 0.9:
            c.disk(x, y, 1, 3); c.disk(x, y, 0, 1)
    for k in range(2):                               # 浮遊するプラス記号
        p = ((f/nf) + k*0.5) % 1.0
        y = FEET - int(p*40); x = C - 9 + k*18
        if 0.15 < p < 0.85:
            c.line(x-2, y, x+2, y, 0, 2); c.line(x, y-2, x, y+2, 0, 2); c.disk(x, y, 0, 1)
    return c

# --- shield: 体を包むバリア膜(二重輪郭＋六角ファセット線＋掃引する光沢) block1で緻密 ---
def shield(f, nf=10):
    c = Canvas(S); ph = f/nf*2*math.pi; rx = 20; ry = 25
    c.ell_ring(C, BODY, rx, ry, 1, 3)                    # 外輪郭
    c.ell_ring(C, BODY, rx-1, ry-1, 1, 4)
    c.ell_ring(C, BODY, rx-2, ry-2, 1, 5)                # 内側で厚み
    pts = [(C + math.cos(k*math.pi/3 + ph*0.2)*rx*0.9,   # 六角ファセットの線
            BODY + math.sin(k*math.pi/3 + ph*0.2)*ry*0.9) for k in range(6)]
    for k in range(6):
        a = pts[k]; b = pts[(k+1) % 6]
        c.line(int(a[0]), int(a[1]), int(b[0]), int(b[1]), 0, 6)
    for t in range(-2, 3):                               # 掃引する明るい光沢の帯
        a = ph + t*0.16
        c.disk(int(C + math.cos(a)*rx), int(BODY + math.sin(a)*ry), 0, 1 if t == 0 else 2)
    a2 = ph + math.pi                                    # 反対側の淡い光沢
    c.disk(int(C + math.cos(a2)*rx), int(BODY + math.sin(a2)*ry), 0, 3)
    for k in range(3):                                   # 内側のきらめき
        aa = ph*1.3 + k*2.1
        c.disk(int(C + math.cos(aa)*rx*0.55), int(BODY + math.sin(aa)*ry*0.55), 0, 2)
    return c

# --- buff_atk: 立ち上る二重の上矢印(攻撃強化)。多フレームでゆっくり上昇 ---
def buff_atk(f, nf=24):
    c = Canvas(S)
    def chev(yy, cc):                                    # 太み(2px)の∧
        c.line(C-7, yy,   C, yy-5, 0, cc); c.line(C, yy-5, C+7, yy,   0, cc)
        c.line(C-7, yy+1, C, yy-4, 0, cc); c.line(C, yy-4, C+7, yy+1, 0, cc)
    for i in range(3):
        p = ((f/nf) + i*0.34) % 1.0
        y = int(FEET - p*46); col = 5 if p > 0.85 else 4
        chev(y, col); chev(y-6, col)
        if 0.25 < p < 0.7:                               # 明るい芯
            c.line(C-3, y-2, C, y-5, 0, 3); c.line(C, y-5, C+3, y-2, 0, 3)
    return c

# --- buff_def: 体に浮かぶ青い盾(シンプルな輪郭＋脈動する光) ---
def buff_def(f, nf=12):
    c = Canvas(S); ph = f/nf*2*math.pi; pulse = 0.5 + 0.5*math.sin(ph)
    W = 9; H = 15; topy = BODY - 8; lx, rx = C-W, C+W
    col = 3 if pulse > 0.5 else 4                        # 脈動する明るさ
    for dx in (0, 1):                                    # 盾の輪郭(2px)だけ
        c.line(lx+dx, topy, rx-dx, topy, 0, col)
        c.line(lx+dx, topy, C-int(W*0.4), topy+H, 0, col)
        c.line(rx-dx, topy, C+int(W*0.4), topy+H, 0, col)
    c.line(C-int(W*0.4), topy+H, C, topy+H+5, 0, col)    # 下の尖り
    c.line(C+int(W*0.4), topy+H, C, topy+H+5, 0, col)
    if pulse > 0.55: c.disk(C, BODY+1, 1, 2)             # 中央でふわっと脈動する光のみ
    return c

if __name__ == '__main__':
    emit('heal',     lambda f: heal(f, 10),     10, PALS['heal'])
    emit('shield',   lambda f: shield(f, 10),   10, PALS['shield'],   gif_ms=80, block=1)
    emit('buff_atk', lambda f: buff_atk(f, 24), 24, PALS['buff_atk'], gif_ms=70, block=1)
    emit('buff_def', lambda f: buff_def(f, 12), 12, PALS['buff_def'], gif_ms=80, block=1)
    print('DONE support/buff effects')
