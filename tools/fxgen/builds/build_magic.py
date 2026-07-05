import sys, math, os, shutil
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 魔法系。物理ヒットの金と差別化したアーケイン(白→シアン→紫)。要素替えは後でパレット差し替え前提。
PAL = [
    (0,0,0,0),          # 0 透明
    (255,255,255,255),  # 1 白コア
    (208,240,255,255),  # 2 淡シアン
    (108,200,255,255),  # 3 シアン
    (158,120,255,255),  # 4 紫
    (96,64,196,255),    # 5 濃紫
    (44,32,88,255),     # 6 暗縁
]
OUT = os.path.join(FXGEN, 'out')
ASSETS = os.path.abspath(os.path.join(FXGEN, '..', '..', 'assets', 'effects'))

def emit(name, fn, nf, S, gif_ms=45, block=2):
    build(name, fn, PAL, S=S, nf=nf, block=block, outdir=OUT, gif_ms=gif_ms)
    dst = os.path.join(ASSETS, name + '_sheet.png')
    if os.path.isdir(ASSETS): shutil.copyfile(os.path.join(OUT, name + '_sheet.png'), dst)
    print(f'{name}: {nf}f/{S}px(block{block}) -> assets/effects/{name}_sheet.png')

# --- A) magic_orb : 脈動する魔力球＋左へなびく尾(飛翔弾・ループ) 32px ---
def orb(f, S=32):
    c = Canvas(S); C = S//2
    ph = math.sin(f/8.0*2*math.pi)
    R = 6 + ph*1.3
    c.sphere(C, C, R, [(1.0,5),(0.72,4),(0.5,3),(0.3,2),(0.14,1)])
    for k in range(4):                      # 尾(左へ・揺れ)
        tx = C - 5 - k*3; ty = C + int(round(math.sin((f+k)/2.2)*1.6))
        c.disk(tx, ty, max(1, 3-k), 4 if k < 2 else 5)
    return c

# --- B) magic_bolt : 発光するレーザー光条(脈動する光冠＋走る白グリント・尖った先端) 48px ---
def bolt(f, S=48):
    c = Canvas(S); C = S//2; tip = S-6; L = 36
    pulse = 0.5 + 0.5*math.sin(f/6.0*2*math.pi)   # 光冠の脈動(0..1)
    for i in range(L):                            # 光条本体(水平・尾へ細く)
        x = tip - i; t = i / L
        halo = 1 if t < 0.85 else 0               # 外側のぼんやり光(脈動で増減)
        if pulse > 0.55 and t < 0.6: halo += 1
        for dy in range(-halo, halo+1):
            if dy == 0: continue
            c.disk(x, C+dy, 0, 3 if abs(dy) == 1 else 4)   # シアン→紫のぼかし
        gw = 1 if t < 0.6 else 0                  # 光冠(内側)
        for dy in range(-gw, gw+1):
            c.disk(x, C+dy, 0, 2 if abs(dy) == gw else 3)
        if t < 0.9:                               # 白コア(芯)
            c.disk(x, C, 0, 1 if t < 0.5 else 2)
    for g in range(3):                            # 芯を走る明るいグリント(発光感)
        gx = tip - ((f*5 + g*13) % L)
        c.disk(gx, C, 1, 1); c.disk(gx, C, 0, 1)
    c.disk(tip, C, 2, 3); c.disk(tip, C, 1, 1); c.disk(tip+2, C, 0, 1)  # 先端の光＋尖り
    return c

# --- C) magic_nova : 着弾の放射バースト(リング＋触手) 32px ---
def nova(f, S=32):
    c = Canvas(S); C = S//2
    if f == 0: c.disk(C, C, 2, 1)
    elif f == 1: c.disk(C, C, 5, 2); c.disk(C, C, 3, 1); c.ring(C, C, 7, 2, 3)
    elif f == 2:
        c.disk(C, C, 3, 1); c.ring(C, C, 10, 2, 3)
        for k in range(6): c.tongue(C, C, k*math.pi/3, 4, 6, 1, 4)
    elif f == 3:
        c.ring(C, C, 13, 1, 4)
        for k in range(6): c.tongue(C, C, k*math.pi/3+0.25, 7, 5, 1, 5)
    elif f == 4:
        c.ring(C, C, 15, 1, 5)
        for k in range(6):
            a = k*math.pi/3+0.4; c.disk(int(C+math.cos(a)*11), int(C+math.sin(a)*11), 1, 3)
    elif f == 5:
        for k in range(6):
            a = k*math.pi/3+0.4; c.disk(int(C+math.cos(a)*13), int(C+math.sin(a)*13), 1, 4)
    else: c.disk(C-9, C+6, 1, 5); c.disk(C+10, C-5, 1, 4)
    return c

# --- D) magic_rune : 詠唱の魔法陣(高解像度で整理・二重リング＋等間隔目盛り＋回転六芒星) 96px/block1 ---
YR = 0.42  # 遠近の平たさ(地面に描かれた円)
def rune(f, S=96):
    c = Canvas(S); C = S//2
    prog = [0.35,0.65,0.9,1.0,1.0,1.0,1.0,0.85,0.6,0.3][min(f,9)]
    Ro = 40*prog; Ri = 26*prog
    rot = f*0.16
    def E(R, v):
        if R > 4: c.ell_ring(C, C, int(R), max(2, int(R*YR)), 1, v)
    E(Ro, 3)                             # 外リング(細)
    E(Ri, 4)                             # 内リング(細)
    if Ro > 6:                           # 二重リング間の等間隔ドット(12個・整然)
        for k in range(12):
            a = k*(2*math.pi/12) + rot
            c.disk(int(C+math.cos(a)*(Ro-4)), int(C+math.sin(a)*(Ro-4)*YR), 1, 2)
    if Ri > 8:                           # 内接する六芒星(細線・塗りつぶさない)
        pts = [(C+math.cos(rot+k*math.pi/3)*Ri, C+math.sin(rot+k*math.pi/3)*Ri*YR) for k in range(6)]
        for tri in [(0,2,4),(1,3,5)]:
            for a, b in [(tri[0],tri[1]),(tri[1],tri[2]),(tri[2],tri[0])]:
                c.line(int(pts[a][0]), int(pts[a][1]), int(pts[b][0]), int(pts[b][1]), 0, 5)
    c.disk(C, C, 2, 4); c.disk(C, C, 1, 1)   # 中心の光
    return c

# --- E) magic_sparkle : きれいな煌めき(中央集約・多フレームで滑らかに星がブルーム) 48px/block1 ---
def _star(c, x, y, arm, diag):
    """4点星(＋任意で斜め)。arm=縦横の腕長, diag=斜めの腕長。"""
    if arm <= 0: return
    c.disk(x, y, 1 if arm >= 3 else 0, 1)
    for k in range(4): c.tongue(x, y, k*math.pi/2, 1, arm, 1, 2)
    if arm >= 3:
        for k in range(4): c.tongue(x, y, k*math.pi/2, 1, max(1, arm-2), 1, 1)  # 芯を白く
    if diag > 0:
        for k in range(4): c.tongue(x, y, k*math.pi/2 + math.pi/4, 1, diag, 1, 3)

def sparkle(f, S=48):
    c = Canvas(S); C = S//2
    # 中央に集約した瞬き位置＋各星の開始フレーム・最大腕長(大小)
    stars = [(C, C-1, 0, 6), (C-7, C+4, 1, 4), (C+7, C+3, 2, 4),
             (C-4, C-6, 3, 3), (C+5, C-6, 4, 3), (C-1, C+7, 5, 4), (C+2, C+1, 6, 3)]
    for (x, y, t0, amax) in stars:
        p = f - t0                          # この星の経過フレーム
        if p < 0 or p > 5: continue
        # 0→bloom→縮小の滑らかな山(6段階)
        env = [0.15, 0.55, 1.0, 0.85, 0.5, 0.2][min(5, p)]
        arm = int(round(amax * env))
        diag = int(round((amax-2) * env)) if env > 0.6 else 0
        _star(c, x, y, arm, diag)
    return c

if __name__ == '__main__':
    emit('magic_orb',     orb,     8, 32, gif_ms=60)
    emit('magic_bolt',    bolt,   10, 48, gif_ms=45)
    emit('magic_nova',    nova,    7, 32, gif_ms=45)
    emit('magic_rune',    rune,   10, 96, gif_ms=60, block=1)
    emit('magic_sparkle', sparkle,12, 48, gif_ms=50, block=1)
    print('DONE magic patterns')
