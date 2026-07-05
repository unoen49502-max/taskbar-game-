import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 戦闘フィードバック(イベント演出・原則1回再生): critical/ko/spawn/levelup/victory
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))

GOLD  = [(0,0,0,0),(255,255,255,255),(255,246,200,255),(255,214,90,255),(255,168,40,255),(210,116,28,255),(120,66,20,255)]
SMOKE = [(0,0,0,0),(255,255,255,255),(232,232,238,255),(184,186,196,255),(132,134,148,255),(86,88,102,255),(50,52,64,255)]
ARC   = [(0,0,0,0),(255,255,255,255),(208,240,255,255),(120,205,255,255),(150,130,255,255),(96,64,196,255),(44,32,88,255)]

def emit(name, fn, nf, pal, S, gif_ms=50, block=2):
    build(name, fn, pal, S=S, nf=nf, block=block, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f/{S}px -> assets/effects/{name}_sheet.png')

def spikes(c, C, n, r0, length, w, core, tip, jit=0.0):
    for k in range(n):
        a = k*(2*math.pi/n) + jit
        c.tongue(C, C, a, r0, length, w, tip); c.tongue(C, C, a, r0, max(1, int(length*0.6)), max(1, w-1), core)

# --- critical: 鋭い会心バースト(白金・大きめの十字スター＋衝撃波) 48px ---
def critical(f, S=48):
    c = Canvas(S); C = S//2
    if f == 0:
        c.disk(C, C, 2, 1)
    elif f == 1:
        c.disk(C, C, 6, 2); c.disk(C, C, 3, 1); spikes(c, C, 4, 2, 8, 2, 1, 3)
    elif f == 2:
        spikes(c, C, 4, 3, 16, 2, 1, 3); spikes(c, C, 4, 3, 8, 1, 2, 4, math.pi/4)
        c.ell_ring(C, C, 11, 11, 2, 2); c.disk(C, C, 4, 1)
    elif f == 3:
        spikes(c, C, 4, 4, 19, 1, 1, 4); spikes(c, C, 4, 4, 9, 1, 3, 4, math.pi/4)
        c.ring(C, C, 16, 1, 3); c.disk(C, C, 2, 2)
    elif f == 4:
        for k in range(4): a = k*math.pi/2; c.tongue(C, C, a, 7, 13, 1, 4)
        c.ring(C, C, 20, 1, 4); c.disk(C, C, 1, 3)
    elif f == 5:
        for k in range(4): a = k*math.pi/2; c.tongue(C, C, a, 12, 8, 1, 5)
        c.ring(C, C, 22, 1, 5)
    else:
        for k in range(4):
            a = k*math.pi/2; c.disk(int(C+math.cos(a)*20), int(C+math.sin(a)*20), 0, 5)
    return c

# --- ko: 撃破のポフッ(閃光→煙の膨張＋灰の破片が飛散) 48px ---
def ko(f, S=48):
    c = Canvas(S); C = S//2
    if f == 0:
        c.disk(C, C, 3, 1)
    elif f == 1:
        c.disk(C, C, 6, 2); c.disk(C, C, 3, 1); spikes(c, C, 6, 2, 6, 2, 1, 2)
    elif f <= 4:
        step = f - 1
        R = 6 + step*3
        c.ell_ring(C, C, R, int(R*0.85), 2, 3)                     # 膨らむ煙
        c.dither(C, C-1, R-2, int(R*0.7), 4, seed=2, dens=0.4)
        c.scatter(C, C, step, 10, [2, 3, 5], seed=4, spread=2.4, v=(5, 6), gravity=0.6)  # 破片
    else:
        step = f - 2
        c.scatter(C, C, step, 8, [4, 5, 6], seed=4, spread=2.4, v=(5, 6), gravity=0.9)
    return c

# --- spawn: 出現(外周リングが収束→光柱→閃光。キャラに重ねる) 64px ---
def spawn(f, S=64):
    c = Canvas(S); C = S//2; FEET = 58; q = f/10.0
    if f <= 5:                                                    # リング収束＋光の粒が集まる
        R = int(28 - f*4)
        c.ell_ring(C, FEET-10, R, max(2, int(R*0.4)), 1, 3)
        for k in range(6):
            a = k*math.pi/3 + f*0.4
            rr = R + 4
            c.disk(int(C+math.cos(a)*rr), int(FEET-10 + math.sin(a)*rr*0.4), 0, 2)
        for i in range(5):                                       # 立ち上る光柱の粒
            p = ((f/10.0) + i*0.2) % 1.0
            c.disk(C-6+i*3, FEET - int(p*30), 0, 2 if i % 2 else 3)
    elif f <= 7:                                                 # 閃光
        c.disk(C, FEET-16, 8-(f-6)*2, 1); c.disk(C, FEET-16, 12, 2)
        for k in range(8): a = k*math.pi/4; c.tongue(C, FEET-16, a, 4, 12-(f-6)*3, 1, 3)
    else:                                                        # 散る光
        step = f-7
        c.scatter(C, FEET-16, step, 8, [2, 3, 4], seed=6, spread=2.6, v=(4, 5), gravity=0.2, rise=0.5)
    return c

# --- levelup: レベルアップ(立ち上る金の光柱＋上矢印＋弾ける星。キャラに重ねる) 64px ---
def levelup(f, S=64):
    c = Canvas(S); C = S//2; FEET = 58; ph = f/12.0
    for i in range(6):                                           # 立ち上る金の粒(光柱)
        p = ((f/12.0) + i*0.16) % 1.0
        x = C - 8 + (i % 3)*8; y = FEET - int(p*48)
        if p < 0.92: c.disk(x, y, 0, 3);
        if p < 0.5: c.disk(x, y, 0, 1)
    for k in range(2):                                           # 上昇する上矢印
        p = ((f/12.0) + k*0.5) % 1.0
        y = FEET - int(p*44); col = 5 if p > 0.8 else 4
        c.line(C-6, y, C, y-5, 0, col); c.line(C, y-5, C+6, y, 0, col)
    if f >= 6:                                                   # 頂点で弾ける星
        s = f-6
        for k in range(6):
            a = k*math.pi/3
            rr = 3 + s*2
            c.tongue(C, FEET-40, a, 2, max(1, 7-s), 1, 2 if s < 2 else 3)
        c.disk(C, FEET-40, max(0, 3-s), 1)
    return c

# --- victory: 勝利(中央から放射する金の光条＋降り注ぐ星屑) 64px ---
def victory(f, S=64):
    c = Canvas(S); C = S//2; ph = f/12.0
    if f <= 4:                                                   # 放射する光条
        for k in range(12):
            a = k*math.pi/6 + (0.1 if f % 2 else 0)
            c.tongue(C, C-2, a, 3, 6 + f*4, 1, 3 if k % 2 else 2)
        c.disk(C, C-2, 3 + f, 1 if f < 2 else 2); c.ring(C, C-2, 6+f*4, 1, 3)
    else:                                                        # 降り注ぐ星屑＋余韻の光
        for i in range(9):
            p = ((f-4)/8.0 + i*0.11) % 1.0
            x = 6 + i*6; y = int(6 + p*40)
            if (i + f) % 2 == 0:
                c.line(x-1, y, x+1, y, 0, 2); c.line(x, y-1, x, y+1, 0, 2)   # きらめく星
        c.ring(C, C-2, min(30, 6+f*4), 1, 4)
    return c

if __name__ == '__main__':
    emit('critical', critical, 7,  GOLD,  48, gif_ms=45)
    emit('ko',       ko,       8,  SMOKE, 48, gif_ms=50)
    emit('spawn',    spawn,    10, ARC,   64, gif_ms=55)
    emit('levelup',  levelup,  12, GOLD,  64, gif_ms=60)
    emit('victory',  victory,  12, GOLD,  64, gif_ms=55)
    print('DONE feedback effects')
