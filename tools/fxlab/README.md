# FX Lab — エフェクト・プレビュー & 生成パイプライン

エフェクト（打撃・弾・必殺技など）を **作りながら実ゲーム文脈で即プレビュー**するための開発ツール。
Electronデモを毎回起動しなくても、ブラウザで開きっぱなしにして詰められる。

## 使い方（プレビュー）

```
py tools/fxlab/serve.py          # ポート8777でサーバ起動＋ブラウザ自動オープン
py tools/fxlab/serve.py 9000     # ポート指定
```

- 左上：**実背景(meadow)＋キャラ(hagumay)＋敵**を置いた文脈でエフェクトを再生。
- 右：シート選択 / FPS / 表示倍率 / ループ間隔 / 背景 / キャラ有無 / 踏み込み / ズーム 等をライブ調整。
  - フレームサイズ・枚数は **横1列・正方フレーム前提で自動判定**（例 432×48 → 48px/9枚）。
- 下段：**全フレームを拡大表示**（クリックでそのフレームに固定＝手動送り、グリッド表示、ホバーでピクセル座標）。
- 「自動: ON」でシート更新を検知して自動リロード（サーバ経由時のみ）。「↻ 再読込」でも即反映。

## 使い方（生成 → 反映）

生成パイプラインは `tools/fxgen/`。ビルドは実アセット `assets/effects/*.png` を直接更新するので、
FX Lab を開いたまま再生成すれば（自動 or 再読込で）そのまま反映される。

```
py tools/fxgen/builds/build_hit.py     # hit_v1 を生成し assets/effects/ を更新
```

- `tools/fxgen/scripts/fxgen.py` … 描画プリミティブ＋build()（コンタクトシート/gifも出力→ tools/fxgen/out/）
- `tools/fxgen/references/palettes.json` … 属性パレット
- `tools/fxgen/builds/` … 各エフェクトのレシピ（ここを編集して詰める）

## ゲーム側の接続

`assets/effects/hit_v1_sheet.png` を `src/game.js` の preload が読み、`hit_v1` アニメ→
`spawnHitFx()`→近接命中 `spawnAttackFx()` で再生。表示倍率は定数 `HIT_FX_SCALE`。
