# BALANCE.md — 数値調整マップ（レベルデザインの入口）

> 目的：強化・育成に関わる数値の「在処」を1枚で把握するための索引。物理的に1ファイルへ集約する代わりに、各モジュールのconfigを完全な状態に保ち、ここを見れば全部の場所が分かるようにする。
> 凡例：**[外]**=命名定数/config済み。**行番号はリファクタで前後するので定数名で辿ること**（grep 推奨）。行は数値集約リファクタ完了時点の目安。

---

## 1. ステータス算出（collection.js / game.js）

| 定数 | 場所 | 意味 | 調整の入口 |
|---|---|---|---|
| `STAT_BASE` [外] | collection.js:542 | 9statの基準値(hp40/atk8…) | 全体の底上げ/底下げ |
| `ROLE_TEMPLATE` [外] | collection.js:544 | ロール7種×9statの係数 | ロールの強弱バランス |
| `RARITY_STAT_MUL` [外] | collection.js:553 | レアあたり+12% | レアリティの価値 |
| `IV_MAP` [外] | collection.js:556 | IV流用(magic←atk / magicRes←def / moveSpd・atkSpd←spd)＋レベル成長対象フラグ。statsOf/baseStatsOf 共用 | ステとIVの対応 |
| `RANK_THRESHOLD` [外] | collection.js:102 | 個体ランク閾値(優1.1/良0.97/除数4) | ランク分布 |
| `levelMul()` / `ALLY_GROWTH` [外] | collection.js:137,560 | レベル成長曲線 | 育成の伸び |
| `RARITY_FROM_RANGE()` [外] | game.js:319 | range→レア変換(clamp round((range-50)/8)) | 敵レア分布 |
| `SHARDS_BASE / SHARDS_PER_RARITY` [外] | game.js:322-323 | 仲間化必要カケラ(8 + rarity*2) | 収集の重さ |
| `CRIT_DEFAULT` [外] | game.js:691 | 既定critRate5/critDmg150(fallback)。※collection の ROLE_TEMPLATE 各行の crit はロール個別値として据え置き | クリの既定 |
| ⚠ `base:{}` (game.js:348) vs `ROLE_TEMPLATE` | game.js:348 / collection.js:544 | **二重系統・要設計判断**（編成キャラは ROLE_TEMPLATE 経由。base はほぼ死に値。NOTE 付与済み） | 今回は触らない（別途） |

## 2. レベル / 経験値 / 個体値（collection.js）

| 定数 | 場所 | 意味 | 調整の入口 |
|---|---|---|---|
| `ALLY_GROWTH` [外] (旧`LEVEL`) | collection.js:137 | 仲間の成長曲線(capMul3.0/levelHalf12/xpBase20/xpExp1.5) | 育成テンポ。※game.js の同名 `LEVEL`(:477 プレイヤー/敵スケール)とは別物 |
| `EXP` [外] | collection.js:143 | 撃破付与EXP(base5/perRarity6) | 経験値効率 |
| `xpNeed()` [外] | collection.js:566 | 必要EXP式 | レベルカーブ |
| `IV_FLOOR / IV_SPAN` [外] | collection.js:99-100 | 個体値の下限0.8/振れ幅0.4(=±20%) | 個体差の幅 |
| `RARITY_GRANT.ivPerRarity/ivCap` [外] | collection.js:246 | IVレア底上げ/上限 | 高レアの上振れ |

## 3. 合体（collection.js）— 集約済み

| 定数 | 場所 | 意味 |
|---|---|---|
| `MERGE` [外] | collection.js:262 | 効率率/上限/進化閾値/必要数など**ほぼ全て**ここ |
| `mergeEffOf()` `mergeCap()` `mergeApplyDelta()` `evoLevelNeed()` [外] | collection.js | MERGE参照の計算 |
| `EVO_TREE` (branch matCount/highRarity) | collection.js:273 | 進化元→先。枝ごとの必要数・高レア条件（構造値） |

## 4. パッシブ（collection.js）— 集約済み

| 定数 | 場所 | 意味 |
|---|---|---|
| `PASSIVE_DEFS` [外] | collection.js:157 | 8系統★1〜★4の効果量 |
| `PASSIVE_SLOTS` [外] | collection.js:222 | 採用枠4 |
| `PASSIVE_MAX_TIER / STAT_TIER_CAP` [外] | collection.js:223-224 | 段クランプ(最大段4 / ステ反映上限2)。旧: 5箇所に直書き散在 |
| `AFFINITY` [外] | collection.js:230 | 系統親和(確率/重み) |
| `RARITY_GRANT` [外] | collection.js:246 | レア補正(段/数/IV) |
| `INHERIT` [外] | collection.js:257 | 昇華(need2/maxTier=PASSIVE_MAX_TIER) |

## 5. 装備（equipment.js）— 全て冒頭に集約済み

`RARITIES/RARITY_JP/RARITY_COLOR/RARITY_WEIGHT`(:15-24) `DROP.rate`(:22) `GOLD_DROP`(:61) `BASE_RANGE`(:33) `AFFIX_COUNT/AFFIX_STATS/AFFIX_BASE/RARITY_AFFIX_MUL/PCT_STATS`(:37-53) `FUSE.need`(:56) `CONVERT_XP`(:58) — すべて [外]。調整は全部この頭で完結。

## 6. ドロップ / 放置（collection.js / game.js）— 集約済み

| 定数 | 場所 | 意味 |
|---|---|---|
| `DROP`(collection) [外] | collection.js:799 | 欠片ドロップ率/量 ※equipment の同名 `DROP` と別物(注記済み) |
| `ORB_RATE` [外] | collection.js:800 | 玉ドロップ率(0.004) |
| `DROP`(equipment) [外] | equipment.js:22 | 装備ドロップ率(0.15) |
| `RARE_CROW` [外] | game.js:398 | 金銀メイ友の出現率(0.006/0.015) |
| `BONUS` / `MEIYU_HOME_SCALE` [外] | game.js:401 / :404 | ボーナス敵挙動 |
| `OFFLINE` [外] | game.js:455 | オフライン精算(上限8h他) |

## 7. ボス / スキル・大技 / 戦闘（game.js）— 集約済み

| 定数 | 場所 | 意味 |
|---|---|---|
| `BOSS` [外] | game.js:607 | ボス倍率(hpMul6/atkMul1.8/scale1.5…) |
| `MOVE_PROFILE` / `SPEED_IV_STRENGTH` / `ENEMY_SPEED_JITTER` [外] | game.js:570 付近 | 移動個体差 |
| `SKILLS` / `SUPPORT_SHOT` / `ULT` / `FIELD` [外] | game.js:626 / :652 / :672 | 各スキル・大技(ULT.dmgMul 等)・設置 |
| `COMBAT_CALC` [外] | game.js:695 | ダメージ計算(mitK80/minFrac0.15/minDamage1/**subMul0.3**=反対ステ由来サブダメ倍率。0で無効=回帰) |
| `KNOCK` [外] | game.js:707 | ノックバック物理 |
| `PLAYER_STATS` / `ENEMY_STATS` [外] | game.js:692-693 | 素ステ既定 |
| `LEVEL`(game) [外] | game.js:477 | プレイヤーLv/敵ステージスケール ※collection の `ALLY_GROWTH` とは別物 |

---

## レベルデザイン時のクイックガイド（どの数字を触ると何が動くか）

- **育成が遅い/速い** → `ALLY_GROWTH`(capMul, levelHalf) と `EXP`, `xpNeed()`
- **ロール間の強弱** → `ROLE_TEMPLATE`
- **レアの価値** → `RARITY_STAT_MUL`, `RARITY_GRANT`, `RARITY_FROM_RANGE`
- **合体の旨味/上限** → `MERGE`(eff系, cap系)
- **進化の重さ** → `MERGE.evoLevel*`, `EVO_TREE` の matCount
- **個体差/ランク** → `IV_FLOOR/IV_SPAN`, `RANK_THRESHOLD`, `RARITY_GRANT.ivPerRarity/ivCap`
- **ハクスラ体験** → equipment.js 冒頭(`DROP.rate`, `RARITY_WEIGHT`, `AFFIX_*`)
- **放置リターン** → `OFFLINE`, `DROP`, `ORB_RATE`, `RARE_CROW`
- **戦闘の手触り** → `COMBAT_CALC`, `KNOCK`, `SKILLS`, `ULT`, `BOSS`, `CRIT_DEFAULT`
- **死にステ(反対ステ)の効き** → `COMBAT_CALC.subMul`（物理はmagic源/魔法はatk源の低倍率サブダメ。属性システムの器・第1段）
- **属性ごとのサブダメ倍率** → `ELEMENT_DEFS[el].subMul`（game.js。攻撃者属性でサブダメだけ倍率差。neutral=1.0で第1段同一。デバフ/貫通は第3段-Bでここに拡張）
- **属性相性(弱点/耐性)** → `ELEMENT_MATCHUP[攻撃][相手]`（game.js。サブダメのみ。炎⇔氷/闇⇔聖=1.5対立、雷→闇聖・炎氷→雷=1.2中間、他/neutral=1.0。全1.0で第2段相当=逃げ道）
- **属性の防御貫通** → `ELEMENT_DEFS[el].resistIgnore`（game.js。サブダメの防御減衰の入力(耐性)を何割無視するか。闇=1.0完全無視/雷=0.5半減/他=0。倍率とは独立軸。applyHitの被ダメパッシブは不変。全0で第3段-A相当=逃げ道）
- **属性の状態異常** → `ELEMENT_DEFS[el].status = {key,dur,mag}`（game.js。命中時に確定付与・リフレッシュ。dur/mag仮値。器=unit.statuses＋tickStatuses）
  - **burn**(炎, mag=毎秒ダメ): 素通しDoT（防御/相性/被ダメパッシブ無視）。tickStatuses
  - **slow**(氷, mag=slowMul目標): 移動/攻撃速度ダウン。updateFieldsでslowMulへ相乗り(field slowとmin)
  - **mres**(聖, mag=magicRes倍率): 魔防ダウン。computeHitでeffMagicRes=magicRes×mag（メイン魔法/サブ両方・B1貫通と乗算一本化）
- **ロール変化(special)の強弱** → game.js `SPECIAL_DEFS[role].statMul`（乗算・仮値。magic=魔導寄り(magic↑/atk↓)・support=回復寄り(graceMul↑/maxHp・def↑/atk↓)）＋位置取りは `SPECIAL_POS`

## 未決（設計判断が要るもの・別途）

- **ステ二重系統の一本化**：game.js `base:{}`（range由来）と collection.js `ROLE_TEMPLATE`（role由来）のどちらを正にするか。編成キャラは ROLE_TEMPLATE 経由なので game.js base はほぼ死に値だが、除去は挙動リスクがあるため設計相談を分けて実施（game.js:348 に NOTE 付与済み）。
