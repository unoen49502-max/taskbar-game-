# タスクバーゲーム 背景マップ 引き継ぎ資料

このセッションで作成した「パララックス背景」HTMLの構造・規約・実装上の注意・Phaser組み込み方針をまとめたものです。Claude Code がこの資料＋各HTMLを読めば、ロジックの理解・移植・再現ができます。

対象ファイル（すべて自己完結の単一HTML）:

| マップ | ファイル | テーマ |
|---|---|---|
| キャンディの森 | `candy-forest-bg-v10.html` | 昼・パステルのお菓子の森 |
| 星空のパステルビーチ | `starry-beach-bg-v7.html` | トワイライトの夜浜＋月光反射 |
| クリスタル洞窟 | `crystal-cave-bg-v9.html` | 暗いラベンダーの洞窟＋発光結晶＋池の反射 |
| おもちゃの町 | `toy-town-bg-v4.html` | 昼・積み木の街＋石畳の道 |

> 別途、既存の「雲の上の花畑」もありますが本セッション対象外です。

---

## 1. 全マップ共通アーキテクチャ

- **キャンバスは 256×128（論理ピクセル）**。プレビューは `image-rendering:pixelated` で `max-width:768px`（×3表示）。
- **横方向シームレスループ**（無限スクロール前提）。縦ループは無し。
- **5レイヤー構成**（奥→手前）。各レイヤーは 256×128 のオフスクリーン canvas に**一度だけ静的に描画**し、毎フレーム合成する。
  - 屋外系: `skyC, farC, midC, nearC, gndC`
  - 屋内/暗転系: `backC, farC, midC, nearC, gndC`（`sky`→`back`）
- **パララックス**: 各レイヤーをスクロール速度 `spd` 倍でずらして合成。奥ほど遅い。
- **アニメは合成段（`compose(t)`）で都度描画**するオーバーレイ（波・発光・反射・風車など）。レイヤーには焼かない。
- 駆動フック:
  - `window.frame = (tms)=>compose(tms/1000)` … 外部から時刻[ms]を渡して1フレーム描く（ヘッドレス検証用）
  - `requestAnimationFrame` ループで `compose(経過秒)` を回す（ブラウザ表示用）
  - `window.__L = {sky/back, far, mid, near, gnd}` … 各レイヤー canvas を外部参照できるフック

### レイヤー合成の肝（シームレスの要）
```js
const spd={sky:.05, far:.16, mid:.42, near:.66, gnd:1.0}; // 例（マップで微差あり）
function layd(g,cv,off){                 // off = cam*spd
  off=((off%W)+W)%W;
  const o=Math.floor(off);               // ★整数化（サブピクセルのヘアライン継ぎ目を防ぐ）
  g.drawImage(cv,-o,0);
  g.drawImage(cv,W-o,0);                 // 2枚並べて途切れさせない
}
function compose(t){
  mg.clearRect(0,0,W,H);
  const cam=t*SPEED;                      // SPEED は 14 or 16
  layd(mg, skyC,  cam*spd.sky);
  layd(mg, farC,  cam*spd.far);
  layd(mg, midC,  cam*spd.mid);
  // …アニメオーバーレイ（mid基準/near基準/gnd基準で screen-x を計算して描く）…
  layd(mg, nearC, cam*spd.near);
  layd(mg, gndC,  cam*spd.gnd);
  // …前景アニメ…
}
```

---

## 2. 共通ヘルパーキット（4ファイルに重複。Phaser移植時は1か所に共通化推奨）

| 関数 | 役割 |
|---|---|
| `hx(hex)` / `hs(arr)` | hex⇄RGB配列。**`hx`は3桁`#fff`も6桁に展開する版を使うこと**（後述） |
| `mix(a,b,t)` | 色を線形補間（**色専用。数値の補間には使わない**） |
| `mk()` | 256×128 オフスクリーン canvas 生成 |
| `R(g,x,y,w,h,c)` | 整数 fillRect ラッパ |
| `BAY/bay/dp` | 4×4 オーダードディザ（グラデのバンディング低減） |
| `ell(g,cx,cy,rx,ry,c)` | 楕円塗り（`rx,ry`は `Math.max(0.5,..)`。**非有限値を渡さない**） |
| `ss(a,b,x)` | smoothstep |
| `mul(seed)` | mulberry32 シード乱数（**決定論的**。`Math.random`は使わない＝再現性のため） |
| `wrap(x,fn)` | タイル可能な描画。`fn(x-W), fn(x), fn(x+W)` を呼ぶ（端をまたぐ物体用） |
| `TS(x,k,p)` | **タイル可能な正弦**。周期 = W/k。**k は整数**にすればシームレス |
| `vn(cpx,cpy,seed)` | タイル可能なバリューノイズ（地面のハイトフィールド起伏用。`cpx`はWの約数: 8/16/32） |
| `layd(g,cv,off)` | 上記のシームレス・パララックス合成 |

---

## 3. デザイン規約（全マップ共通の意図）

これはコードからは読み取りにくいので明文化します。

1. **タスクバー表示帯 = y50〜128**（論理px）。プレビューの `#strip` はこの帯を切り出したもの。**重要な内容はこの帯に収める**。
2. **空（上空）は本ゲームでは描画されない**。だから上空のグラデ・月・星に頼らず、**帯の中だけで画が成立する物量**を持たせる。屋外系は「長物（ヤシ・鍾乳石・時計塔・街灯・旗）」で縦を埋める。屋内（洞窟）は元々囲まれているので相性◎。
3. **空気遠近**: 奥ほど大気色へ寄せて淡く・低コントラストに。手前は彩度・コントラスト高め。奥行きが弱いと感じたら**奥になるほど強く霞ませる**（おもちゃの町は最奥/奥/前列の3段）。
4. **地面はベタ塗りにしない**。屋外は `vn` のハイトフィールド起伏＋左上ライト。**道（おもちゃの町）は遠近の敷石**（奥は小・密、手前は大・粗、各石に上面＋側面の段差＝立体）。**「壁」に見えたら遠近不足のサイン**。
5. **ディテールはクラスタ化**（休息域を作る）。均一にばらまくと「ゴミが散乱」して見える。
6. **シームレス**: 輪郭の正弦は `TS` の整数 k、`layd` は `Math.floor` でオフセット整数化。端をまたぐ物体は `wrap`。地面タイルは**行ごとのステップが W の整数分割**になるよう `step=W/nst` で配置するとループする。
7. アニメは控えめな環境演出（揺らめき・発光・反射・回転）。

---

## 4. ⚠️ 実装上のハマりどころ（このセッションで実際に踏んだもの）

再実装時に再発しやすいので必ず確認すること。

1. **グローバル `const/let` 名が `window` プロパティと衝突 → ブラウザでのみ SyntaxError**
   - `top`, `name`, `length`, `parent`, `self`, `closed`, `frames`, `location`, `status`, `origin` などは `window` の変更不可プロパティ。トップレベルで `const top=...` と宣言すると**ブラウザだけ**で `SyntaxError`（Node/ヘッドレスでは出ない）。
   - 実例: クリスタル洞窟で `const top=...` → 修正で `const floorY=...` にリネーム。
   - 対策: 地面輪郭などは `floorY` / `streetY` / `waterY` 等の名前にする。トップレベル宣言名を上記予約語と被らせない。

2. **`mix()` に3桁hex `#fff` / `#000` を渡すと壊れる**
   - 旧 `hx()` は6桁前提。`#fff` を渡すと青チャンネルが `NaN→0` になり、結果が金色/オリーブ色に化ける（おもちゃの町の道で発生）。
   - 対策: `hx` を**3桁展開対応**にする（下記）。あるいは `mix` には必ず6桁hexを渡す。
   ```js
   const hx=h=>{ if(h.length===4) h='#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3];
     return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; };
   ```

3. **`ctx.ellipse/arc` に非有限値（NaN/Infinity）を渡すとブラウザは例外**（napi-rs等は黙認）。`ell` の半径は `Math.max(0.5, …)` でガードし、座標にNaNを混入させない。

4. **シームレス継ぎ目**: `TS` の k を非整数にする、`layd` のオフセットを整数化し忘れる、地面タイルの間隔が W を割り切らない、のいずれかで縦の継ぎ目が出る。

---

## 5. 検証ワークフロー（推奨）

「ビルド→ヘッドレスでPNG化→自己レビュー→修正→再PNG→OKなら確定」を徹底。
- ヘッドレス: `@napi-rs/canvas` で `document/canvas/rAF` をモックし、HTML内の `<script>` を eval、`window.frame(tms)` を N 回呼んで `#main` を×3でPNG保存。
- **継ぎ目チェック**: フレームPNGを `np.roll(img, W*scale/2, axis=1)` で半周ずらし、中央（x=0/256境界）に不連続が無いか目視。
- **帯チェック**: 論理 y50〜128（×3なら 150〜384）をクロップして、タスクバー表示で成立しているか確認。
- Node では出ない**ブラウザ専用エラー**（§4-1）があるので、トップレベル宣言名の予約語スキャンも行う。

---

## 6. Phaser / Electron への組み込み方針（3案）

このHTMLは「素の canvas＋独自 compose ループ」。Phaserに乗せる主な選択肢:

**A) CanvasTexture を毎フレーム更新（最小移植・アニメ完全維持）**
- 各HTMLの描画ロジックをそのままモジュール化し、`compose(t)` の出力 `#main`(256×128) を Phaser の `CanvasTexture` に毎フレーム `refresh()`。
- Sprite/Image にそのテクスチャを貼り、画面幅に合わせてスケール。横スクロールは `compose` 内の `cam` を進めるだけ。
- 長所: 見た目・アニメ・反射・発光が完全一致。短所: 毎フレームCPU描画（256×128と小さいので軽い）。

**B) ロジックを Phaser Scene に移植**
- ヘルパーキットを共通 util 化、各レイヤー canvas を `preload/create` 段で一度生成し `CanvasTexture` 化。
- `mid/near` 基準のアニメ（反射・発光・波・風車）は `update(time)` で screen-x を計算してオーバーレイ描画（または別 CanvasTexture）。
- 長所: Phaser流に統合。短所: compose の screen-x 計算（`(x - cam*spd)%W`）を丁寧に移す必要。

**C) レイヤーを静止シームレスPNGに書き出して TileSprite（最速・ただしアニメは落ちる）**
- 各レイヤー canvas（`window.__L`）を 256×128 のPNGで書き出し、Phaser の `TileSprite` で `tilePositionX` を `spd` 比で動かす＝パララックス。
- 長所: GPUで軽い・実装が素直。短所: **波/発光/反射/風車などの compose アニメは失われる**（必要なら別途スプライトで再現）。
- 書き出しが必要ならこちらで対応可能（各レイヤーPNG＋メタ）。

> 推奨: まずは **A案**（CanvasTextureを毎フレーム更新）。サイズが小さく軽い上、見た目が完全に一致し、マスターの「Claude.ai設計→Claude Code実装」の手戻りが最小。

各HTMLが外部提供するフック: `window.__L`(レイヤー), `window.frame(tms)`(1フレーム描画)。これを使えばA/B/Cいずれも実装しやすい。

---

## 7. 各マップの構造サマリ

共通: 256×128 / 5レイヤー / `compose(t)`、`cam=t*SPEED`、`layd` でパララックス。

### 7-1. キャンディの森 `candy-forest-bg-v10`
- レイヤー: `skyC, farC, midC, nearC, gndC`
- パララックス: `{sky:.05, far:.16, mid:.42, near:.66, gnd:1.0}` / `SPEED=16`
- 固有関数: `canopyBand`(綿あめ樹冠帯), `candyTree`(飴ストライプ幹＋綿あめ), `shroom`(ペパーミント渦キノコ), `gumdrop`, `flower`, `tuft`
- 地面: **草地メドウ**（候補にあった茶色チョコ土は「ゴミ散乱」に見えてNG→緑のパステル草地に変更済み）。`vn`起伏＋花。
- スタイル: 鮮やかパステル・ふんわり。

### 7-2. 星空のパステルビーチ `starry-beach-bg-v7`
- レイヤー: `skyC, farC, midC, nearC, gndC`
- パララックス: `{sky:.05, far:.16, mid:.4, near:.66, gnd:1.0}` / `SPEED=16`
- 主要定数: `HOR=74`(水平線), `SHORE=98`(汀線), `MX=182`(月のx)
- 固有関数: `palmTree`(長物・連続幹＋羽状フロンド), `isleSil`(遠景岩礁), `rock/rockCluster`, `grassTuft`, `driftwood`, `pebble`, `seaweed`, `tidepool`, `shell`, `starfish`
- アニメ(compose): `moonpath(t,moonScreenX)`(月光の水面反射光柱), 水面グリント, `foam(t)`(寄せ返す波)
- ポイント: **空無しでも成立する物量**（海＋砂浜の小物＋ヤシ）。月は薄い空帯にあり、夜の雰囲気は寒色＋水面反射で担保。`top` は gnd 内ローカル（衝突回避）。

### 7-3. クリスタル洞窟 `crystal-cave-bg-v9`
- レイヤー: `backC, farC, midC, nearC, gndC`
- パララックス: `{back:.08, far:.2, mid:.42, near:.68, gnd:1.0}` / `SPEED=14`
- 主要定数: `BANK=108`(結晶の基底), `WATER=113`(池の基準), `floorY(x)`(床輪郭), `waterY(x)`(**波打つ池の縁**)
- 固有関数: `shard`(ファセット結晶・上向き), `shardDown`(下向き), `crystalCluster`(シード乱数で尖塔/群生/中型を作り分け＝形のバリエ), `hangCluster`, `crystalStalactite`(太い鍾乳石の下部に結晶を生やす＝生え際を明確化), `stalactite`
- アニメ(compose): 結晶グローの脈動, `reflections(t,cam)`(各結晶の screen-x 直下に鏡像反射＋揺らぎ), 池のシマー, 浮遊する発光スポア
- ポイント: 暗転の最初。**地面に空気遠近**(`hazeFloor`)。地面最上部の明るい縁取りは除去済み。`const top`→`const floorY` にリネーム済み（§4-1）。

### 7-4. おもちゃの町 `toy-town-bg-v4`
- レイヤー: `backC, farC, midC, nearC, gndC`
- パララックス: `{back:.08, far:.2, mid:.45, near:.7, gnd:1.0}` / `SPEED=14`
- 主要定数: `STREET=107`(道の上端＝建物の接地ライン)
- 固有関数: `building`(積み木の家・シード乱数で色/高さ/屋根/窓), `blockRect`(縁取り付き積み木), `roofTri/roofRound(+C版)`, `toyWindow(+C版)`, `clockTower`(帯内に収まる高さに調整済み), `lamppost`, `abcBlock`
  - **`C`付き版は色をハイズ（霞）させて引数で渡せる版**。`building(…, haze)` の `haze` で全色を `P.haze` に寄せる＝空気遠近。
- アニメ(compose): `bunting(t,cam)`(揺れる旗ガーランド), `pinwheel(t,sx,sy)`(回る風車), `spinTop`(回るコマ), 浮遊風船
- 道: **遠近の石畳舗装**（`STREET`から手前へ、行ごと `step=W/nst` でタイル配置＝ループ可。石は上面＝明＋側面＝暗の段差で立体、ニュートラルな石色＋色むら＋暗い目地）。**奥の家は道(`STREET`)へ接地**させて浮き防止。空気遠近は最奥(haze≈0.7)/奥(0.5)/前列(0)の3段。
- 注意: 道のコードで3桁hexを多用していたため `hx` を**3桁対応版**にしてある（§4-2）。

---

## 8. まとめ（最短手順）

1. 共通ヘルパー（§2、`hx`は3桁対応版）を1モジュールに。
2. 各マップを「5レイヤー生成関数 ＋ `compose(t)`」として移植。定数・`spd`・`SPEED`は§7のとおり。
3. Phaserは**A案（CanvasTexture毎フレーム更新）**から。`window.__L`/`window.frame` を流用。
4. §3の規約（帯y50-128・空無し物量・空気遠近・遠近地面・シームレス）と §4のハマりどころを厳守。
5. 検証は§5（PNG化→継ぎ目ロール→帯クロップ→予約語スキャン）。
