"""magic archetype(orb/bolt/nova) を属性色に差し替えて量産。
フレーム関数はパレットインデックスを返すだけなので、PALを差し替えるだけで色替えできる。"""
import sys, os, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_magic as M           # orb/bolt/nova, OUT, ASSETS を再利用
from fxgen import build

# 7ロール: [透過, 白コア, 淡, 中, 主, 濃, 暗縁] を属性ごとに。白コアは共通(発光の芯)。
ELEMENTS = {
    'arcane':  M.PAL,
    'fire':    [(0,0,0,0),(255,255,255,255),(255,238,196,255),(255,198,92,255),(255,132,40,255),(202,58,22,255),(92,26,14,255)],
    'ice':     [(0,0,0,0),(255,255,255,255),(224,246,255,255),(150,222,255,255),(88,172,246,255),(48,112,202,255),(22,52,110,255)],
    'thunder': [(0,0,0,0),(255,255,255,255),(255,250,206,255),(255,232,110,255),(246,198,40,255),(176,128,22,255),(84,66,20,255)],
    'dark':    [(0,0,0,0),(255,255,255,255),(214,196,236,255),(172,120,222,255),(120,58,182,255),(70,30,112,255),(30,14,50,255)],
    'holy':    [(0,0,0,0),(255,255,255,255),(255,252,226,255),(255,240,168,255),(255,218,108,255),(230,178,70,255),(150,110,42,255)],
}
ARCH = [('orb', M.orb, 8, 32, 60), ('bolt', M.bolt, 10, 48, 45), ('nova', M.nova, 7, 32, 45)]

def gen():
    made = []
    for el, pal in ELEMENTS.items():
        if el == 'arcane':
            continue  # arcane は既存の magic_orb/bolt/nova を使う(重複生成しない)
        for base, fn, nf, S, ms in ARCH:
            name = f'magic_{base}_{el}'
            build(name, fn, pal, S=S, nf=nf, block=2, outdir=M.OUT, gif_ms=ms)
            dst = os.path.join(M.ASSETS, name + '_sheet.png')
            if os.path.isdir(M.ASSETS): shutil.copyfile(os.path.join(M.OUT, name + '_sheet.png'), dst)
            made.append(name)
    return made

if __name__ == '__main__':
    made = gen()
    print(f'generated {len(made)} element variants:')
    for n in made: print(' ', n)
