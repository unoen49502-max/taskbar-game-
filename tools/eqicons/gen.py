"""gen.py - 装備アイコン生成(武器タイプ×レアリティ)。
既存の 64x64 アイコン画風(角丸の暗タイル＋レア色ボーダー＋中央に白グリフ)に合わせる。
4x(256px)で描いて LANCZOS 縮小=既存のなめらかさに一致。assets/equipment/weapon_<type>_<rarity>.png を出力。
実行: python tools/eqicons/gen.py  (Python313)
"""
import os, math
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'equipment')
SS = 4          # supersample
S = 64 * SS     # 256

RARITY_COLOR = {  # equipment.js と一致
    'common': (216, 216, 216), 'magical': (95, 224, 106), 'rare': (74, 168, 255),
    'epic': (185, 95, 224), 'legendary': (255, 207, 58), 'mythic': (255, 77, 109),
}
RARITIES = ['common', 'magical', 'rare', 'epic', 'legendary', 'mythic']
WHITE = (236, 250, 240, 255)
GOLD = (255, 224, 130, 255)


def mix(a, b, t):
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))


def tile(rarity):
    """角丸の暗タイル＋レア色ボーダー(4x)。"""
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    col = RARITY_COLOR[rarity]
    fill = mix(col, (12, 15, 22), 0.86)                 # レア色をほのかに帯びた暗フィル
    rad = 22 * SS
    m = 2 * SS                                          # 外周マージン
    bw = 4 * SS                                         # ボーダー幅
    d.rounded_rectangle([m, m, S - m, S - m], radius=rad, fill=col + (255,))          # ボーダー(下地=レア色)
    d.rounded_rectangle([m + bw, m + bw, S - m - bw, S - m - bw], radius=rad - bw, fill=fill + (255,))  # 内側フィル
    return img


# --- 各武器グリフ(256キャンバス, 縦向き・上が刃先) ---
def sword(d, col, accent):
    cx = 128
    d.polygon([(cx, 30), (cx + 34, 150), (cx - 34, 150)], fill=col)       # 刃(細三角)
    d.rectangle([cx - 34, 150, cx + 34, 150], fill=col)
    d.polygon([(cx - 34, 148), (cx + 34, 148), (cx + 30, 168), (cx - 30, 168)], fill=col)  # 刃の付け根
    d.rectangle([cx - 60, 168, cx + 60, 186], fill=col)                    # 鍔
    d.rectangle([cx - 12, 186, cx + 12, 226], fill=accent)                 # 柄
    d.ellipse([cx - 16, 224, cx + 16, 252], fill=col)                      # 柄頭


def dagger(d, col, accent):
    cx = 128
    d.polygon([(cx, 60), (cx + 26, 150), (cx - 26, 150)], fill=col)        # 短い刃
    d.rectangle([cx - 44, 150, cx + 44, 166], fill=col)                    # 鍔
    d.rectangle([cx - 10, 166, cx + 10, 206], fill=accent)                 # 柄
    d.ellipse([cx - 13, 202, cx + 13, 226], fill=col)


def staff(d, col, accent):
    cx = 128
    d.rectangle([cx - 11, 78, cx + 11, 226], fill=accent)                  # 杖の柄
    d.ellipse([cx - 20, 214, cx + 20, 236], fill=col)                      # 石突
    d.ellipse([cx - 20, 56, cx + 20, 96], fill=col)                        # 宝珠の縁(白)
    d.ellipse([cx - 30, 40, cx + 30, 100], outline=col, width=6)           # 爪(リング)
    d.ellipse([cx - 15, 61, cx + 15, 91], fill=RARITY_COLOR_CUR)           # 宝珠(レア色)


def bow(d, col, accent):
    cx = 132
    # 弓本体(縦の弧・右開き)
    bbox = [cx - 78, 40, cx + 66, 216]
    d.arc(bbox, start=-64, end=64, fill=col, width=13)
    # 弦(上下の先端を直線で)
    r = math.radians
    x1 = cx + (bbox[2] - bbox[0]) / 2 * math.cos(r(-64)) + (bbox[0] + bbox[2]) / 2 - cx
    ytop = (bbox[1] + bbox[3]) / 2 + (bbox[3] - bbox[1]) / 2 * math.sin(r(-64))
    ybot = (bbox[1] + bbox[3]) / 2 + (bbox[3] - bbox[1]) / 2 * math.sin(r(64))
    xtip = (bbox[0] + bbox[2]) / 2 + (bbox[2] - bbox[0]) / 2 * math.cos(r(64))
    d.line([(xtip, ytop), (xtip, ybot)], fill=accent, width=5)
    # 矢(水平・右向き)
    ay = 128
    d.line([(cx - 66, ay), (cx + 74, ay)], fill=accent, width=7)
    d.polygon([(cx + 86, ay), (cx + 66, ay - 16), (cx + 66, ay + 16)], fill=col)  # 鏃


def axe(d, col, accent):
    cx = 128
    d.rectangle([cx - 10, 42, cx + 10, 224], fill=accent)                  # 柄(縦・長め)
    d.ellipse([cx - 16, 214, cx + 16, 238], fill=accent)                   # 石突
    # 双刃(labrys): 左右対称に上下へ張り出し中央がくびれる三日月刃=斧と一目で分かる
    for s in (1, -1):
        d.polygon([
            (cx + s * 6, 66),
            (cx + s * 54, 58), (cx + s * 98, 58),
            (cx + s * 80, 104),
            (cx + s * 98, 150), (cx + s * 54, 150),
            (cx + s * 6, 118),
        ], fill=col)


GLYPHS = {'sword': sword, 'staff': staff, 'bow': bow, 'axe': axe, 'dagger': dagger}
RARITY_COLOR_CUR = (74, 168, 255)  # staff の宝珠色(ループ内で更新)


def main():
    global RARITY_COLOR_CUR
    os.makedirs(OUT, exist_ok=True)
    n = 0
    for rarity in RARITIES:
        RARITY_COLOR_CUR = RARITY_COLOR[rarity]
        gcol = GOLD if rarity in ('legendary', 'mythic') else WHITE  # グリフ色(伝説/神話は金)
        accent = mix(gcol[:3], (60, 66, 80), 0.35) + (255,)   # 柄など=やや暗い白(立体感)
        for tp, fn in GLYPHS.items():
            base = tile(rarity)
            gl = Image.new('RGBA', (S, S), (0, 0, 0, 0))
            gd = ImageDraw.Draw(gl)
            # 影(1px下)→本体 で軽い縁取り
            fn(gd, gcol, accent)
            out = Image.alpha_composite(base, gl)
            out = out.resize((64, 64), Image.LANCZOS)
            out.save(os.path.join(OUT, 'weapon_%s_%s.png' % (tp, rarity)))
            n += 1
    print('wrote %d icons -> %s' % (n, OUT))


if __name__ == '__main__':
    main()
