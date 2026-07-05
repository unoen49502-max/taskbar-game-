import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 汎用ヒット(打撃)。要素色でない金〜白の"叩いた火花"。小さめ・控えめ〜パンチの効いた数パターン。
PAL = [
    (0,0,0,0),          # 0 透明
    (255,255,255,255),  # 1 白コア
    (255,248,214,255),  # 2 淡黄ハロ
    (255,212,86,255),   # 3 金
    (250,142,40,255),   # 4 橙(先端/残火)
    (206,216,232,255),  # 5 銀(衝撃波)
    (150,110,70,255),   # 6 暗い残火
]
S = 32; C = 16
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))

def emit(name, fn, nf, gif_ms=40):
    build(name, fn, PAL, S=S, nf=nf, block=2, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f -> assets/effects/{name}_sheet.png')

def spikes(c, n, r0, length, w, core, tip, jit=0.0):
    for k in range(n):
        a = k*(2*math.pi/n) + jit
        c.tongue(C, C, a, r0, length, w, tip)
        c.tongue(C, C, a, r0, max(1, length*0.6), max(1, w-1), core)

def arc(c, R, a0, a1, w, val, steps=22):
    for i in range(steps):
        t = i/(steps-1); a = a0 + (a1-a0)*t
        ww = w * (0.5 + 0.5*math.sin(t*math.pi))  # 中央太く両端細く
        c.disk(int(round(C+math.cos(a)*R)), int(round(C+math.sin(a)*R)), max(0, int(round(ww))), val)

# --- A) hit_flash : 最小・柔らかい丸い閃光(スパイク無し・一番地味) ---
def flash(f):
    c = Canvas(S)
    if f == 0: c.disk(C,C,2,1)
    elif f == 1: c.disk(C,C,4,2); c.disk(C,C,2,1)
    elif f == 2: c.disk(C,C,6,2); c.disk(C,C,3,3); c.disk(C,C,1,1)
    elif f == 3: c.disk(C,C,6,3); c.disk(C,C,3,2)
    elif f == 4: c.ring(C,C,6,1,4); c.disk(C,C,2,3)
    else: c.ring(C,C,7,1,6)
    return c

# --- B) hit_spark : 鋭い4点スパーク(小さくシャープ・軽い) ---
def spark(f):
    c = Canvas(S)
    if f == 0: c.disk(C,C,1,1); spikes(c,4,1,3,1,1,2)
    elif f == 1: c.disk(C,C,3,2); spikes(c,4,2,6,2,1,3); c.disk(C,C,2,1)
    elif f == 2: spikes(c,4,2,9,1,3,4,0.1); c.disk(C,C,2,2); c.disk(C,C,1,1)
    elif f == 3: spikes(c,4,3,8,1,3,4,0.2); c.disk(C,C,1,3)
    elif f == 4: spikes(c,4,5,5,1,4,4,0.3)
    else:
        for k in range(4):
            a=k*math.pi/2+0.3; c.disk(int(C+math.cos(a)*9),int(C+math.sin(a)*9),1,6)
    return c

# --- C) hit_ring : 衝撃波リング＋少数スパーク(波の広がり) ---
def ring(f):
    c = Canvas(S)
    if f == 0: c.disk(C,C,2,1)
    elif f == 1: c.ring(C,C,4,2,3); c.disk(C,C,1,1)
    elif f == 2: c.ell_ring(C,C,7,5,2,5); spikes(c,4,3,4,1,2,3,0.4); c.disk(C,C,1,2)
    elif f == 3: c.ell_ring(C,C,10,7,1,5)
    elif f == 4:
        c.ell_ring(C,C,12,8,1,6)
        for k in range(4):
            a=k*math.pi/2+0.4; c.disk(int(C+math.cos(a)*9),int(C+math.sin(a)*6),1,4)
    elif f == 5:
        for k in range(4):
            a=k*math.pi/2+0.4; c.disk(int(C+math.cos(a)*11),int(C+math.sin(a)*7),1,6)
    else: c.disk(C-8,C+5,1,6); c.disk(C+9,C-4,1,6)
    return c

# --- D) hit_star : 6点スター→残火(パンチ有り・少し派手) ---
def star(f):
    c = Canvas(S)
    if f == 0: c.disk(C,C,1,1); spikes(c,6,1,3,1,1,3)
    elif f == 1: c.disk(C,C,3,2); spikes(c,6,2,6,2,1,3); c.disk(C,C,2,1)
    elif f == 2: spikes(c,6,2,9,2,3,4,0.15); c.disk(C,C,3,2); c.disk(C,C,1,1)
    elif f == 3: spikes(c,6,3,8,1,3,4,0.3); c.disk(C,C,1,3); c.scatter(C,C,1,8,[3,4],seed=5,spread=2.2,v=(4,5),gravity=0.5)
    elif f == 4: c.scatter(C,C,2,10,[3,4,4],seed=5,spread=2.3,v=(4,5),gravity=0.7)
    elif f == 5: c.scatter(C,C,3,8,[4,4,6],seed=5,spread=2.3,v=(4,5),gravity=0.9)
    else: c.scatter(C,C,4,4,[4,6,6],seed=5,spread=2.3,v=(4,5),gravity=1.1)
    return c

# --- E) hit_slash : 小さな斬撃クレセント(素早い横薙ぎ) ---
def slash(f):
    c = Canvas(S)
    a0, a1 = -0.9, 0.9    # 上→下の弧(右向き)
    if f == 0: c.disk(int(C+math.cos(a0)*10), int(C+math.sin(a0)*10), 1, 1)
    elif f == 1: arc(c, 10, a0, a0+0.9, 1, 3); arc(c, 10, a0, a0+0.7, 1, 1)
    elif f == 2: arc(c, 10, a0, a1, 2, 3); arc(c, 10, a0, a1*0.8, 1, 1); arc(c, 10, a0, a1, 1, 4)
    elif f == 3: arc(c, 11, a0+0.2, a1, 1, 3); arc(c, 11, a0+0.2, a1*0.8, 1, 1)
    elif f == 4:
        for k,t in enumerate([0.2,0.6,1.0]):
            a=a0+(a1-a0)*t; c.disk(int(C+math.cos(a)*12),int(C+math.sin(a)*12),1,4)
    else: c.disk(int(C+math.cos(a1)*13),int(C+math.sin(a1)*13),1,6)
    return c

if __name__ == '__main__':
    emit('hit_flash', flash, 6)
    emit('hit_spark', spark, 6)
    emit('hit_ring',  ring,  7)
    emit('hit_star',  star,  7)
    emit('hit_slash', slash, 6)
    print('DONE hit variants (32px, small)')
