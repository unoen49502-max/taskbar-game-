"""build.py - Field Lab(配置プレビュー)の自己完結HTMLを生成する。
使うPNGを base64 data-URI で template.html に埋め込み、fieldlab.html を出力。
Artifact(claude.ai)としてスマホから開ける単一ファイルにするための埋め込みが目的。
実行: python tools/fieldlab/build.py  (Python313 の絶対パス推奨)
"""
import base64, json, os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
HERE = os.path.dirname(__file__)

# key -> リポジトリ相対パス。主人公+味方+フィールド+meadow背景のみ(v1)。
ASSET_FILES = {
    'hagumay_full':   'assets/hagumay_full_fix.png',     # 0-3 idle / 4-9 run
    'hagumay_walk':   'assets/hagumay_walk_fix.png',     # 0-6
    'hagumay_attack': 'assets/hagumay_attack_fix.png',   # 0-6
    'hagumay_attack2':'assets/hagumay_attack2_fix.png',  # 0-6
    'hagumay_damage': 'assets/hagumay_damage_fix.png',   # 0-4
    'hagumay_down':   'assets/hagumay_down_fix.png',      # 0-6
    'accmarl':        'assets/accmarl_small_idle.png',   # 0-5
    'field_heal':     'assets/effects/field_heal_sheet.png',
    'field_slow':     'assets/effects/field_slow_sheet.png',
    'meadow_far':     'assets/meadow/meadow-layer-far.png',
    'meadow_mid':     'assets/meadow/meadow-layer-mid.png',
    'meadow_near':    'assets/meadow/meadow-layer-near.png',
    'meadow_gnd':     'assets/meadow/meadow-layer-gnd.png',
}
# 大技(ult)エフェクト: メテオ系/連撃系 × 6属性 (128px×16f)。キャラ足元で発動して確認。
for _el in ('fire', 'ice', 'thunder', 'dark', 'holy', 'neutral'):
    for _kind in ('meteor', 'combo'):
        ASSET_FILES['ult_%s_%s' % (_el, _kind)] = 'assets/effects/ult_%s_%s_sheet.png' % (_el, _kind)


def data_uri(path):
    with open(path, 'rb') as fh:
        b64 = base64.b64encode(fh.read()).decode('ascii')
    return 'data:image/png;base64,' + b64


def main():
    assets = {}
    total = 0
    for key, rel in ASSET_FILES.items():
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            raise SystemExit('missing asset: ' + rel)
        uri = data_uri(p)
        assets[key] = uri
        total += len(uri)
    with open(os.path.join(HERE, 'template.html'), encoding='utf-8') as fh:
        html = fh.read()
    html = html.replace('"__ASSETS__"', json.dumps(assets))
    out = os.path.join(HERE, 'fieldlab.html')          # Artifact用(page-content-only)
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write(html)
    # スマホでファイル直開き用のスタンドアロン版(doctype/head/viewport付き)。
    standalone = (
        '<!doctype html><html lang="ja"><head>'
        '<meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '</head><body>\n' + html + '\n</body></html>'
    )
    out2 = os.path.join(HERE, 'fieldlab_standalone.html')
    with open(out2, 'w', encoding='utf-8') as fh:
        fh.write(standalone)
    print('wrote', out)
    print('wrote', out2)
    print('embedded %d assets, ~%.0f KB base64' % (len(assets), total / 1024))


if __name__ == '__main__':
    main()
