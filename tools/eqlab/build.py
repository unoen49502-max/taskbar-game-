"""build.py - Icon Lab(装備アイコン確認ツール)の自己完結HTMLを生成。
assets/equipment の全アイコンを base64 で template.html に埋め込み、eqlab.html / eqlab_standalone.html を出力。
Artifact(claude.ai)としてスマホから開ける単一ファイルにするための埋め込みが目的。
実行: python tools/eqlab/build.py  (Python313)
"""
import base64, json, os, glob

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HERE = os.path.dirname(__file__)
EQ = os.path.join(ROOT, 'assets', 'equipment')


def data_uri(path):
    with open(path, 'rb') as fh:
        return 'data:image/png;base64,' + base64.b64encode(fh.read()).decode('ascii')


def main():
    assets = {}
    total = 0
    # 全スロットのタイプアイコン(<slot>_<type>.png)。テーマ: 武器=文房具/防具=服/アクセ=装飾。
    TYPES = {
        'weapon': ['pencil', 'scissors', 'marker', 'multipen', 'highlighter', 'cutter'],
        'armor': ['hoodie', 'sailor', 'jacket', 'sneakers', 'beret'],
        'accessory': ['ring', 'necklace', 'bracelet', 'ribbon', 'pendant', 'gadget'],
    }
    for slot, ts in TYPES.items():
        for t in ts:
            p = os.path.join(EQ, '%s_%s.png' % (slot, t))
            if os.path.isfile(p):
                key = '%s_%s' % (slot, t); assets[key] = data_uri(p); total += len(assets[key])
    # レア枠(assets/ui/frame_<rarity>.png)も埋め込む
    for p in sorted(glob.glob(os.path.join(ROOT, 'assets', 'ui', 'frame_*.png'))):
        key = os.path.splitext(os.path.basename(p))[0]
        uri = data_uri(p)
        assets[key] = uri
        total += len(uri)
    with open(os.path.join(HERE, 'template.html'), encoding='utf-8') as fh:
        html = fh.read()
    html = html.replace('"__ASSETS__"', json.dumps(assets))
    with open(os.path.join(HERE, 'eqlab.html'), 'w', encoding='utf-8') as fh:
        fh.write(html)
    standalone = ('<!doctype html><html lang="ja"><head><meta charset="utf-8">'
                  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
                  '</head><body>\n' + html + '\n</body></html>')
    with open(os.path.join(HERE, 'eqlab_standalone.html'), 'w', encoding='utf-8') as fh:
        fh.write(standalone)
    print('wrote eqlab.html / eqlab_standalone.html - %d icons, ~%.0f KB base64' % (len(assets), total / 1024))


if __name__ == '__main__':
    main()
