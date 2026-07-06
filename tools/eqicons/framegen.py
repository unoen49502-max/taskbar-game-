"""framegen.py - 装備スロット枠(レア枠)。ornate・豪華版。
金属ベベル枠(立体)＋四隅の面取り宝石＋角ブラケット＋辺の飾り＋発光。レア度で豪華化。
グリッド32を ×3=96px。レア色で recolor。サンプルアイコンを内側に乗せてモンタージュ出力。
"""
import os
import numpy as np
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
G = 32
SCALE = 3
S = G * SCALE

RARITY = {
    'common': (182, 186, 196), 'magical': (95, 224, 106), 'rare': (74, 168, 255),
    'epic': (185, 95, 224), 'legendary': (255, 207, 58), 'mythic': (255, 77, 109),
}
TIER = {'common': 0, 'magical': 1, 'rare': 2, 'epic': 3, 'legendary': 4, 'mythic': 5}
OUT = (26, 22, 32, 255)
WHITE = (255, 255, 255, 240)


def hx(c): return (c[0], c[1], c[2], 255)
def lighten(c, t): return tuple(int(c[i] + (255 - c[i]) * t) for i in range(3)) + (255,)
def darken(c, t): return tuple(int(c[i] * (1 - t)) for i in range(3)) + (255,)
def canvas(): return np.zeros((G, G, 4), np.uint8)


def ring(a, inset, top, right, bottom, left, round_c=True):
    x0 = y0 = inset; x1 = y1 = G - 1 - inset
    for x in range(x0, x1 + 1):
        a[y0, x] = top; a[y1, x] = bottom
    for y in range(y0, y1 + 1):
        a[y, x0] = left; a[y, x1] = right
    if round_c:
        for (cx, cy) in [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]:
            a[cy, cx] = (0, 0, 0, 0)


def gem(a, cx, cy, r, base, lite, dark):
    """面取りダイヤ宝石(左上=明/右下=暗＋きらめき)。"""
    for dy in range(-r, r + 1):
        w = r - abs(dy)
        for dx in range(-w, w + 1):
            col = base
            if dx <= 0 and dy <= 0: col = lite
            if dx >= 1 and dy >= 1: col = dark
            if 0 <= cy + dy < G and 0 <= cx + dx < G:
                a[cy + dy, cx + dx] = col
    if r >= 2:
        a[cy - 1, cx - 1] = WHITE


def style(rarity):
    a = canvas(); c = RARITY[rarity]; t = TIER[rarity]
    base, lite, dark, sh = hx(c), lighten(c, 0.6), darken(c, 0.42), darken(c, 0.22)
    # 金属ベベル枠(外=暗縁 / ベベル=上左明・右下暗 / 中=base / 内=影 / 内縁=暗)
    ring(a, 1, OUT, OUT, OUT, OUT)
    ring(a, 2, lite, dark, dark, lite)          # ベベルのハイライト/シャドウ
    ring(a, 3, base, sh, sh, base)              # 主色(右下やや暗)
    ring(a, 4, sh, dark, dark, sh)              # 内側の影
    ring(a, 5, OUT, OUT, OUT, OUT)              # 内縁の暗線(窓の縁)
    if t >= 4:                                  # 豪華: さらに内側に lite の細線
        ring(a, 4, lite, lite, lite, lite) if False else None
    # 四隅の宝石(tierでサイズ)
    r = [1, 1, 2, 2, 3, 3][t]
    for (gx, gy) in [(3, 3), (G - 4, 3), (3, G - 4), (G - 4, G - 4)]:
        gem(a, gx, gy, r, base, lite, dark)
    # 角ブラケット(高レア): 角から辺へ伸びる金の腕
    if t >= 3:
        L = [0, 0, 0, 3, 4, 5][t]
        for (gx, gy, dx, dy) in [(3, 3, 1, 0), (3, 3, 0, 1), (G - 4, 3, -1, 0), (G - 4, 3, 0, 1),
                                 (3, G - 4, 1, 0), (3, G - 4, 0, -1), (G - 4, G - 4, -1, 0), (G - 4, G - 4, 0, -1)]:
            for i in range(1, L):
                x, y = gx + dx * i, gy + dy * i
                if 0 <= x < G and 0 <= y < G:
                    a[y, x] = lite if i == 1 else base
    # 辺の中点アクセント(tier>=2)
    if t >= 2:
        m = G // 2
        for (mx, my, o) in [(m, 2, (0, 1)), (m, G - 3, (0, -1)), (2, m, (1, 0)), (G - 3, m, (-1, 0))]:
            a[my, mx] = lite
            if t >= 4:
                a[my + o[1], mx + o[0]] = base
                a[my, mx - 1] = base; a[my, mx + 1] = base
    return a


def glow(frame_img, rarity, tier):
    if tier < 2:
        return None
    c = RARITY[rarity]
    g = Image.new('RGBA', frame_img.size, (c[0], c[1], c[2], 0))
    g.putalpha(frame_img.split()[3])
    g = g.filter(ImageFilter.GaussianBlur(radius=[0, 0, 3, 4, 6, 9][tier]))
    arr = np.array(g); arr[:, :, 3] = (arr[:, :, 3] * [0, 0, 0.35, 0.5, 0.8, 1.0][tier]).astype(np.uint8)
    return Image.fromarray(arr, 'RGBA')


def render(rarity, sample):
    frame = Image.fromarray(style(rarity), 'RGBA').resize((S, S), Image.NEAREST)
    pad = 22
    out = Image.new('RGBA', (S + pad * 2, S + pad * 2), (0, 0, 0, 0))
    gl = glow(frame, rarity, TIER[rarity])
    if gl is not None:
        for off in ([(0, 0)] if TIER[rarity] < 4 else [(0, 0), (0, 0)]):
            out.alpha_composite(gl, (pad + off[0], pad + off[1]))
    inner = Image.new('RGBA', (S - 30, S - 30), (14, 14, 20, 100))
    out.alpha_composite(inner, (pad + 15, pad + 15))
    if sample is not None:
        ic = sample.resize((60, 60), Image.NEAREST)
        out.alpha_composite(ic, (pad + (S - 60) // 2, pad + (S - 60) // 2))
    out.alpha_composite(frame, (pad, pad))
    return out


def emit_frames():
    """ゲーム用の枠PNG(枠＋宝石のみ・中央透明・発光なし=CSS box-shadowで付ける)を書き出す。
    サイズ=96px(グリッド32×3)。assets/ui/frame_<rarity>.png。UI(inventory/Icon Lab)がスロットに重ねる。"""
    ui = os.path.join(ROOT, 'assets', 'ui')
    os.makedirs(ui, exist_ok=True)
    for r in RARITY:
        frame = Image.fromarray(style(r), 'RGBA').resize((S, S), Image.NEAREST)
        frame.save(os.path.join(ui, 'frame_%s.png' % r))
    print('emitted 6 frames -> assets/ui/frame_<rarity>.png')


def main():
    d = os.path.join(ROOT, 'tools', 'eqicons', '_out')
    os.makedirs(d, exist_ok=True)
    emit_frames()
    sp = r'C:\Users\user\AppData\Local\Temp\claude\C--Users-user-taskbar-game\92445c10-5255-4a61-ba80-1d75bcc18d74\scratchpad\stat\pencil.png'
    sample = Image.open(sp).convert('RGBA') if os.path.isfile(sp) else None
    rars = ['common', 'magical', 'rare', 'epic', 'legendary', 'mythic']
    cell = S + 44; pad = 10
    W = pad + len(rars) * (cell + pad); H = pad + cell + 24
    sheet = Image.new('RGBA', (W, H), (234, 234, 240, 255))
    dr = ImageDraw.Draw(sheet)
    for ri, r in enumerate(rars):
        im = render(r, sample)
        x = pad + ri * (cell + pad)
        sheet.paste(im, (x + (cell - im.width) // 2, pad), im)
        dr.text((x + 10, pad + cell + 2), r, fill=(80, 80, 90))
    sheet.save(os.path.join(d, 'frames.png'))
    print('saved', os.path.join(d, 'frames.png'))


if __name__ == '__main__':
    main()
