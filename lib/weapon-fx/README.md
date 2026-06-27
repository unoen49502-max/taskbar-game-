# weapon-fx — ポータブル弾エフェクトライブラリ

Phaser 3.60+ 向けの、**コード生成だけ**で動く弾エフェクト集です。
ピクセルアート風の弾テクスチャ・飛行アニメ・トレイル（軌跡）・着弾エフェクトを
すべて `Graphics` と `Tween` で描画するため、**スプライト素材は一切不要**です。

- 依存：**Phaser 3.60+ のみ**。特定ゲームのコードには依存しません。
- 配布形態：この `weapon-fx/` フォルダを丸ごとコピーするだけ。

---

## 導入

1. `weapon-fx/` フォルダを流用先プロジェクトの任意の場所（例 `lib/weapon-fx/`）にコピー。
2. 使いたいシーンから import する。

```js
import {
  generateWeaponTextures,
  drawBulletTrails,
  spawnHitEffect,
  spinBullet,
  BULLET_SCALE,
} from './lib/weapon-fx/index.js';
```

> ブラウザで ES Modules を使う場合は `index.html` で `<script type="module">` を使用してください（拡張子 `.js` 付きの相対 import が必要）。

---

## 使い方（最小4ステップ）

### 1. テクスチャ生成（シーンの `create()` で1回）

```js
create() {
  generateWeaponTextures(this);   // fx_xxx テクスチャを一括生成（重複生成は自動スキップ）

  // トレイル描画用の Graphics を1つ用意しておく
  this._trailGfx = this.add.graphics();
  this._trailGfx.setDepth(14);
}
```

### 2. 弾を撃つ（生成直後にアニメ関数を呼ぶ）

```js
const bullet = this.physics.add.sprite(x, y, 'fx_knuckle');
bullet.setRotation(angle);
bullet._fxType  = 'default';  // トレイル/着弾の種類（下表）
bullet._fxLevel = 3;          // 1〜。大きいほど派手（省略時1）
spinBullet(this, bullet, BULLET_SCALE);   // 飛行アニメ
bullet.setVelocity(vx, vy);
```

### 3. トレイル描画（シーンの `update()` で毎フレーム）

```js
update(time) {
  // 弾を入れている physics group の配列を渡す
  drawBulletTrails(this._trailGfx, [this.bullets, this.spreadBullets], time);
}
```

### 4. 着弾エフェクト（敵に当たった瞬間）

```js
spawnHitEffect(this, enemy.x, enemy.y, bullet._fxType || 'default');
```

---

## 弾スプライトに付けるメタ

| プロパティ | 内容 |
|------------|------|
| `_fxType` | トレイル・着弾の種類を選ぶキー（下の対応表） |
| `_fxLevel` | 1以上の整数。粒子数・サイズ・色が派手になる。省略時 `1` |
| `_bonusColors` | `cannon` 専用。弾の周囲を回るハートの色配列（任意） |

---

## 用意済みテクスチャ（`generateWeaponTextures` が生成するキー）

| テクスチャキー | 見た目 |
|----------------|--------|
| `fx_knuckle` | 金色グロー弾（円） |
| `fx_starlight` | ピンクの星 |
| `fx_breaker` | 大きな金の星（残像つき） |
| `fx_nova` / `fx_nova_pink` | 金 / ピンクの星弾 |
| `fx_cannon` | ハート光弾 |
| `fx_fortress_close` | 大きなハート |
| `fx_fortress_mid` | オレンジ高速弾 |
| `fx_fortress_snipe` | 貫通金星弾 |
| `fx_galaxy` | ピンク＋紫の星弾 |
| `fx_feather` / `fx_wing` | 白いキラキラ |

## `_fxType` 対応表（トレイル & 着弾）

`'default'`（ナックル系）, `'starlight'`, `'breaker'`, `'galaxy'`, `'nova'`,
`'cannon'`, `'fortress'`, `'feather'`, `'wing'`

未知の値を渡した場合は `'default'`（金色リング）として扱われます。

---

## 飛行アニメ関数の使い分け

| 関数 | 向き |
|------|------|
| `animateGlowBullet(scene, bullet)` | 円形グロー弾（ナックル・キャノン等）。脈動＋明滅 |
| `animateStarBullet(scene, bullet, scale?)` | 星形弾（シュート・ブレイカー等）。回転＋明滅 |
| `animateBullet(scene, bullet)` | `animateStarBullet` の別名（後方互換） |
| `spinBullet(scene, bullet, scale?)` | 全方位弾（ノヴァ等）。拡縮＋明滅 |

---

## 描画プリミティブ（自作エフェクトを足したいとき）

`px(g,x,y,color,a)` / `circle(g,cx,cy,r,color,a)` / `ring(g,cx,cy,r,thick,color,a)` /
`twinkle(g,x,y,size,color,a)` を export しています。`scene.make.graphics()` に対して
これらを呼び、`g.generateTexture(key, w, h)` で独自の弾テクスチャを作れます。

---

## パフォーマンス指針

- 着弾エフェクトは同時 **30個** まで（超過分は古いものから自動破棄）。
- トレイルは弾 group をまとめて1枚の `Graphics` に毎フレーム `clear()`→再描画。
  弾ごとに `Graphics` を作らないこと。
- 画面外に出た弾は呼び出し側で `destroy()` すること（このライブラリは管理しない）。

---

## ライセンス / 出自

`docs/effect_lab_v10_fix.html` のプロトタイプを 1:1 移植したもの。
コードのみで完結するため、流用先での素材ライセンス管理は不要です。
