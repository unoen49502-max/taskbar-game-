import sys, math, os
# パス解決はファイル位置基準(どのcwdから実行してもOK)。tools/fxgen/ を基準にする。
FXGEN = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
sys.path.insert(0, os.path.join(FXGEN, 'scripts'))
from fxgen import Canvas, build

# 汎用ヒット(打撃)。白閃光→金火花スパイク→薄い衝撃波→重力付き残火。要素色でない"叩いた火花"。
IMPACT = [
    (0,0,0,0),          # 0 透明
    (255,255,255,255),  # 1 白コア(閃光)
    (255,248,210,255),  # 2 淡黄ハロ
    (255,210,80,255),   # 3 金(火花本体)
    (250,140,36,255),   # 4 橙(火花先端/残火)
    (208,220,236,255),  # 5 銀青(衝撃波リング)
    (120,86,66,255),    # 6 暗い残火
]

S = 48; C = 24  # cx, cy

def spikes(c, n, r0, length, w_base, val_core, val_tip, jitter, xbias):
    for k in range(n):
        ang = k*(2*math.pi/n) + jitter
        # +X(右)方向のスパイクを少し長く= 左から殴られて右へ抜ける方向性
        fwd = 1.0 + xbias*max(0.0, math.cos(ang))
        L = length*fwd
        c.tongue(C, C, ang, r0, L, w_base, val_tip)          # 外殻(先端色)
        c.tongue(C, C, ang, r0, L*0.6, max(1, w_base-1), val_core)  # 芯(金)

def frame(f):
    c = Canvas(S)
    if f == 0:  # 予備: 接触直前の小さな十字閃光
        c.disk(C, C, 2, 1)
        for k in range(4):
            ang = k*math.pi/2
            c.tongue(C, C, ang, 2, 4, 1, 2)
        return c
    if f == 1:  # 閃光ピーク: 白コア+淡黄ハロ+鋭い8スパイク+速い衝撃波
        c.disk(C, C, 7, 2)          # 淡黄ハロ
        spikes(c, 8, 3, 9, 2, 3, 2, 0.0, 0.35)
        c.ell_ring(C, C, 9, 6, 2, 5)  # 衝撃波(平たい銀青)
        c.disk(C, C, 4, 1)          # 白コア
        return c
    if f == 2:  # スパイク伸長+衝撃波拡大、コアが白→金
        spikes(c, 8, 3, 13, 2, 3, 4, 0.2, 0.4)
        c.ell_ring(C, C, 14, 9, 2, 5)
        c.ell_ring(C, C, 15, 10, 1, 4)  # 外縁を橙で
        c.disk(C, C, 3, 2)
        c.disk(C, C, 2, 1)
        return c
    if f == 3:  # スパイク最長で細く(橙先端)、衝撃波は薄く消えかけ
        spikes(c, 8, 4, 16, 1, 3, 4, 0.4, 0.45)
        c.ell_ring(C, C, 19, 12, 1, 4)
        c.disk(C, C, 2, 3)
        c.disk(C, C, 1, 2)
        # 破片が飛び始める(右上へ)
        c.scatter(C, C, 1, 10, [3, 4], seed=7, spread=2.2, v=(5, 6), gravity=0.5)
        return c
    if f == 4:  # 火花が残火に分解、右上へ飛散(重力)
        c.scatter(C, C, 2, 14, [3, 4, 4], seed=7, spread=2.4, v=(5, 6), gravity=0.7)
        c.disk(C, C, 1, 3)
        return c
    if f == 5:  # 残火が弧を描いて落下
        c.scatter(C, C, 3, 12, [4, 4, 6], seed=7, spread=2.4, v=(5, 6), gravity=0.9)
        return c
    if f == 6:  # まばらな残火
        c.scatter(C, C, 4, 9, [4, 6, 6], seed=7, spread=2.4, v=(5, 6), gravity=1.05)
        return c
    if f == 7:  # ほぼ消散
        c.scatter(C, C, 5, 5, [6, 6, 4], seed=7, spread=2.4, v=(5, 6), gravity=1.2)
        return c
    # f == 8: 最後の火の粉一片
    c.scatter(C, C, 6, 2, [6, 4], seed=7, spread=2.4, v=(5, 6), gravity=1.35)
    return c

OUT = os.path.join(FXGEN, 'out')          # 中間物(シート/コンタクトシート/gif)
build('hit_v1', frame, IMPACT, S=S, nf=9, block=2, outdir=OUT, gif_ms=42)
# ゲームの実アセットへ直接反映(FX Lab プレビューがこれを読む=コピー手順不要)
import shutil
dst = os.path.join(FXGEN, '..', '..', 'assets', 'effects', 'hit_v1_sheet.png')
if os.path.isdir(os.path.dirname(dst)):
    shutil.copyfile(os.path.join(OUT, 'hit_v1_sheet.png'), dst)
    print('-> assets/effects/hit_v1_sheet.png を更新')
print('built hit_v1 (48px/9f)')
