/* TBH - STEP 9-a: 装備データ構造 + ドロップ生成 + 所持インベントリ
 *
 *  装備1個 = データオブジェクト {id, slot, name, rarity, icon, base, affixes, special, locked}。
 *  - slot: weapon(武器→base.atk) / armor(防具→base.def) / accessory(アクセ→base控えめ・affix主体)
 *  - rarity: common/magical/rare/epic/legendary (高レアほど base 高・affix 本数多)
 *  - affixes: [{stat, value}] 9種ステータスから抽選。本数・値域はレアリティで決まる
 *  - special: 特殊効果スロット (今は器のみ null。将来アクセのロール変化等を入れる差込口)
 *  - locked: お気に入りロック (今は false。付け替えSTEPで使う)
 *
 *  ここは「落ちる・持つ」までのデータ層。装着/ステータス反映は次STEP(9-b)。
 *  確率・値域・本数・レアリティ重みは全てここの定数で変数管理する。
 */
(function (global) {
  // === 変数管理: 全チューニング値 =============================================
  // 6段階(弱→強)。mythic=神話は固有武器専用の最上位。通常ドロップ/合成には出さず、ボス限定でのみ入手。
  const RARITIES = ['common', 'magical', 'rare', 'epic', 'legendary', 'mythic'];
  const LEGENDARY_IDX = RARITIES.indexOf('legendary'); // 通常抽選/合成の上限(mythic に届かせない)
  const RARITY_JP = { common: 'ふつう', magical: 'マジカル', rare: 'レア', epic: 'エピック', legendary: '伝説', mythic: '神話' };
  // レアリティ色 (枠表示用)。inventory.js / ドロップ表示で共有。※index.html の .rar-* にも同値あり(要同期)。
  const RARITY_COLOR = {
    common: '#d8d8d8', magical: '#5fe06a', rare: '#4aa8ff', epic: '#b95fe0', legendary: '#ffcf3a', mythic: '#ff4d6d',
  };

  const DROP = { rate: 0.15 }; // 装備ドロップ率 (約7体に1個。欠片と同じ約2倍カットで整合)。※欠片の Collection.DROP とは別物
  // ドロップ時のレアリティ抽選の重み (高レアほど低確率)。mythic=0=通常抽選には出ない(ボス固有ドロップ専用)。
  const RARITY_WEIGHT = { common: 60, magical: 25, rare: 10, epic: 4, legendary: 1, mythic: 0 };

  // スロットの主能力 (base に入る9種ステータスのキー)。accessory は base なし(affix主体)。
  const SLOT_MAIN = { weapon: 'atk', armor: 'def', accessory: null };
  const SLOT_JP = { weapon: '武器', armor: '防具', accessory: 'アクセ' };
  const SLOT_NOUN = { weapon: '剣', armor: '盾', accessory: '指輪' }; // 表示名の語尾(武器はタイプ別 noun を優先)
  const SLOTS = ['weapon', 'armor', 'accessory'];

  // スロット別タイプ(種類による性能差)。全3スロットが持つ。テーマ: 武器=文房具/防具=服/アクセ=装飾。
  //   noun=表示名 / main=base に入る主ステ(accessoryは null=base無し・affix主体) / baseMul=base倍率 /
  //   bias=affix抽選で重み付けする"らしい"ステ(乗りやすくなる)。全て定数で調整可。
  const SLOT_TYPES = {
    weapon: { // 文房具。main=物攻/魔攻、baseMulで重軽。
      pencil:      { noun: '鉛筆',     main: 'atk',   baseMul: 1.0,  bias: ['atk', 'def', 'hp'] },              // バランス万能
      scissors:    { noun: 'はさみ',   main: 'atk',   baseMul: 0.75, bias: ['critRate', 'moveSpd', 'atkSpd'] }, // 会心・機動
      marker:      { noun: 'マーカー', main: 'magic', baseMul: 1.0,  bias: ['magic', 'magicRes', 'hp'] },       // 魔法アタッカー
      multipen:    { noun: '多色ペン', main: 'atk',   baseMul: 0.8,  bias: ['atkSpd', 'critRate', 'critDmg'] }, // 手数・会心
      highlighter: { noun: '蛍光ペン', main: 'magic', baseMul: 0.9,  bias: ['magic', 'hp', 'magicRes'] },       // 魔法耐久
      cutter:      { noun: 'カッター', main: 'atk',   baseMul: 1.25, bias: ['atk', 'knockback', 'critDmg'] },   // 重撃・KB
    },
    armor: { // 服。main=物防、タイプで守りの個性。
      hoodie:   { noun: 'パーカー',   main: 'def', baseMul: 1.0,  bias: ['def', 'hp', 'magicRes'] },       // 万能タンク
      sailor:   { noun: 'セーラー服', main: 'def', baseMul: 0.9,  bias: ['magicRes', 'hp', 'magic'] },     // 魔防寄り
      jacket:   { noun: 'ジャケット', main: 'def', baseMul: 0.95, bias: ['def', 'critRate', 'magicRes'] }, // 攻守バランス
      sneakers: { noun: 'スニーカー', main: 'def', baseMul: 0.7,  bias: ['moveSpd', 'atkSpd', 'critRate'] },   // 俊足(base低)
      beret:    { noun: 'ベレー帽',   main: 'def', baseMul: 0.8,  bias: ['magic', 'magicRes', 'hp'] },      // 魔道士帽
    },
    accessory: { // 装飾。base なし(main:null)・affix主体。タイプで偏重。
      ring:     { noun: '指輪',       main: null, baseMul: 1, bias: ['atk', 'critRate', 'critDmg'] },   // 攻・会心
      pendant:  { noun: 'ペンダント', main: null, baseMul: 1, bias: ['magic', 'magicRes', 'hp'] },       // 魔・耐久
      bracelet: { noun: 'ブレスレット', main: null, baseMul: 1, bias: ['hp', 'def', 'magicRes'] },        // 生存
      ribbon:   { noun: 'リボン',     main: null, baseMul: 1, bias: ['moveSpd', 'atkSpd', 'critRate'] }, // 機動
      necklace: { noun: 'ネックレス', main: null, baseMul: 1, bias: ['magic', 'critDmg', 'atk'] },        // 火力寄り
      gadget:   { noun: 'ガジェット', main: null, baseMul: 1, bias: ['critDmg', 'atkSpd', 'moveSpd'] },   // 手数・会心の小物
    },
  };
  const TYPE_IDS = { weapon: Object.keys(SLOT_TYPES.weapon), armor: Object.keys(SLOT_TYPES.armor), accessory: Object.keys(SLOT_TYPES.accessory) };
  const WEAPON_AFFIX_BIAS_W = 4; // bias 対象 stat の抽選重み(非bias=1)。大きいほどタイプ色が濃くなる。

  // 属性武器: 武器に element を付与できる。装備すると player.element がその属性になり、攻撃に
  //   属性サブダメ＋状態異常(炎=燃焼/氷=鈍足/雷=半貫通/闇=防御無視/聖=魔防down)が乗る(game.js ELEMENT_DEFS)。
  //   代償として base(主ステ)を ELEMENT_BASE_MUL 倍に下げる=生火力↔戦術性のトレードオフ。
  const WEAPON_ELEMENTS = ['fire', 'ice', 'thunder', 'dark', 'holy'];
  const ELEMENT_JP = { fire: '炎', ice: '氷', thunder: '雷', dark: '闇', holy: '聖' };
  const ELEMENT_CHANCE = { common: 0, magical: 0, rare: 0.30, epic: 0.35, legendary: 0.40, mythic: 0 }; // mythic は固有武器で固定(o.element)
  const ELEMENT_BASE_MUL = 0.85; // 属性付き武器の base 減衰(約15%減)

  // 固有レア武器(神話ティア)。各タイプに1本、唯一無二(同じものは同時に1本しか持てない=ボスから未所持のみ落ちる)。
  // ステは mythic ティアで生成(数値が破格)＋固有名。アイコンは weapon_<type>_mythic。効果は数値のみ(固有効果は次段)。
  const UNIQUE_WEAPONS = [
    { id: 'grovran',  type: 'cutter',   name: '覇断のグロヴラン', element: 'ice' },
    { id: 'seraphis', type: 'marker',   name: '星詠みのセラフィス', element: 'holy' },
    { id: 'ixion',    type: 'multipen', name: '疾風のイクシオン', element: 'thunder' },
    { id: 'agni',     type: 'scissors', name: '双牙アグニ', element: 'fire' },
    { id: 'yoiga',    type: 'pencil',   name: '宵闇のヨイガ', element: 'dark' },
  ];
  const UNIQUE_BY_ID = {};
  UNIQUE_WEAPONS.forEach((u) => { UNIQUE_BY_ID[u.id] = u; });
  const BOSS_UNIQUE = { rate: 0.12 }; // ボス撃破ごとの固有ドロップ率(未所持の固有からランダム1本)。希少価値の要=変数管理。

  // 主能力(base)のレアリティ別レンジ [min,max]。weapon=atk / armor=def に使う。
  const BASE_RANGE = {
    common: [3, 5], magical: [5, 8], rare: [8, 12], epic: [12, 18], legendary: [18, 26], mythic: [30, 42],
  };
  // affix 本数のレアリティ別レンジ [min,max] (このレンジ内でランダム)。
  const AFFIX_COUNT = {
    common: [0, 1], magical: [1, 1], rare: [2, 2], epic: [3, 3], legendary: [4, 4], mythic: [5, 5],
  };
  // affix に乗りうる9種ステータス。
  const AFFIX_STATS = ['atk', 'def', 'magic', 'magicRes', 'moveSpd', 'atkSpd', 'critRate', 'critDmg', 'knockback', 'hp'];
  const STAT_JP = {
    atk: '物攻', def: '物防', magic: '魔攻', magicRes: '魔防', moveSpd: '移動',
    atkSpd: '攻速', critRate: 'クリ率', critDmg: 'クリ倍率', knockback: 'ノックバック', hp: 'HP',
  };
  // stat ごとの素の値域 [min,max] (1段ぶん)。レアリティ係数を掛けて最終値にする。
  const AFFIX_BASE = {
    atk: [2, 5], def: [2, 5], magic: [2, 5], magicRes: [2, 5], moveSpd: [1, 3],
    atkSpd: [1, 3], critRate: [2, 5], critDmg: [5, 15], knockback: [5, 15], hp: [15, 40], // hpは絶対値大(フォールバック用)
  };
  const RARITY_AFFIX_MUL = { common: 1, magical: 1.3, rare: 1.7, epic: 2.2, legendary: 3, mythic: 4.2 };
  // === 案イ(装備-1/大確定): ドロップ元の「敵HP(ステージ深度の安定軸)」に連動してスケール =====
  // 基礎値/affix値ともスケール基準は敵maxHp(=ilvl相当)。敵atkはホードで薄くした(別軸)ので基準に使わない。
  //   weapon base(atk) = 敵HP × WEAPON_BASE_FRAC[rarity] / armor base(def) = 敵HP × ARMOR_BASE_FRAC[rarity]
  //   affix値(atk/def/magic/magicRes/hp) = 敵HP × AFFIX_FRAC[stat] × RARITY_AFFIX_MUL[rarity]
  // moveSpd/atkSpd/crit系は非連動(従来 AFFIX_BASE)。敵実ステ無しは BASE_RANGE/AFFIX_BASE へフォールバック。
  // 目標=legendaryフルで素ステ+40〜50%(装備-2試算・stage23基準で逆算)。全て仮値(通しプレイで微調整)。
  const WEAPON_BASE_FRAC = { common: 0.05, magical: 0.07, rare: 0.10, epic: 0.12, legendary: 0.15, mythic: 0.21 }; // 敵HP比→atk
  const ARMOR_BASE_FRAC = { common: 0.03, magical: 0.045, rare: 0.06, epic: 0.075, legendary: 0.09, mythic: 0.13 }; // 敵HP比→def
  const AFFIX_FRAC = { atk: 0.03, def: 0.013, magic: 0.03, magicRes: 0.013, hp: 0.22 }; // 敵HP比(素ステ絶対値の差でstat別に調整)
  // %表記の stat (詳細表示で末尾に % を付ける)。
  const PCT_STATS = { critRate: true, critDmg: true, knockback: true };

  // 合成: 同レア need 個 → 1段上のレア1個 (STEP9-c)。need は変数管理(今は9)。
  const FUSE = { need: 9 };
  // 経験値変換で得る経験値 (レアリティ別。高レアほど多い。捨てるか格上げか迷う程度に)。変数管理。
  const CONVERT_XP = { common: 8, magical: 20, rare: 45, epic: 100, legendary: 220, mythic: 600 };
  // 金メイ友(loot)の格上ドロップ (STEP9-d)。boost=レアリティ抽選を何段上げるか、count=ドロップ数。
  // A方式: 通常の重み抽選で出た段を boost ぶん上げる(テーブル全体が上にずれる)。変数管理。
  const GOLD_DROP = { boost: 1, count: 2 };

  // === 内部状態 ===============================================================
  const items = []; // 所持装備 (未装着のストック。上限は今は無し)
  // メインキャラの装着状態 (スロットごとに1個。null=空)。仲間スロットは作らない。
  const equipped = { weapon: null, armor: null, accessory: null };
  let idSeq = 0;
  const listeners = [];
  const emit = () => listeners.forEach((fn) => fn());

  const ri = (min, max) => min + Math.floor(Math.random() * (max - min + 1)); // 整数 [min,max]
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  // 重み付き抽選: bias に含まれる要素を WEAPON_AFFIX_BIAS_W 倍で選ぶ(武器タイプの affix 偏重用)。
  function weightedPick(arr, bias) {
    const w = arr.map((s) => (bias && bias.indexOf(s) >= 0 ? WEAPON_AFFIX_BIAS_W : 1));
    let total = 0; for (const v of w) total += v;
    let x = Math.random() * total;
    for (let i = 0; i < arr.length; i++) { x -= w[i]; if (x < 0) return arr[i]; }
    return arr[arr.length - 1];
  }

  // 重み抽選でレアリティを決める。boost>0 で「出た段を boost ぶん上げる」(A方式の格上げ)。
  function rollRarity(boost) {
    let total = 0;
    for (const r of RARITIES) total += RARITY_WEIGHT[r] || 0;
    let x = Math.random() * total;
    let idx = RARITIES.length - 1;
    for (let i = 0; i < RARITIES.length; i++) {
      x -= RARITY_WEIGHT[RARITIES[i]] || 0;
      if (x < 0) { idx = i; break; }
    }
    idx = Math.min(idx + (boost || 0), LEGENDARY_IDX); // 上限は legendary(mythic は通常抽選に出さない)
    return RARITIES[idx];
  }

  // affix を1本生成 (stat 抽選 → value 生成)。dropStats(敵実ステ)があり AFFIX_FRAC 対象statなら
  // 敵実ステ連動でスケール、それ以外(moveSpd/atkSpd/crit系・未指定)は従来の AFFIX_BASE 固定レンジ。
  function makeAffix(rarity, used, dropStats, bias) {
    const pool = AFFIX_STATS.filter((s) => !used[s]); // 同じ stat の重複は避ける
    if (!pool.length) return null;
    const stat = bias ? weightedPick(pool, bias) : pick(pool); // bias=武器タイプの偏重(あれば重み抽選)
    used[stat] = true;
    const mul = RARITY_AFFIX_MUL[rarity] || 1;
    const es = dropStats ? dropStats.hp : null; // スケール基準=敵HP(深度の安定軸)
    let value;
    if (es != null && AFFIX_FRAC[stat] != null) {
      value = Math.max(1, Math.round(es * AFFIX_FRAC[stat] * mul)); // 案イ: 敵HP連動
    } else {
      const [lo, hi] = AFFIX_BASE[stat]; // 非連動stat/フォールバック
      value = Math.max(1, Math.round(ri(lo, hi) * mul));
    }
    return { stat, value };
  }

  // 装備1個を生成 (ドロップ実体)。slot 未指定ならランダム、rarity 未指定なら抽選。
  function makeItem(opts) {
    const o = opts || {};
    const slot = o.slot || pick(SLOTS);
    const rarity = o.rarity || rollRarity(o.rarityBoost || 0); // rarityBoost=格上げ段数(金ドロップ用)
    const ds = o.dropStats || null; // 案イ: 敵実ステ(数値スケールの基準)。未指定なら固定値へフォールバック
    // タイプ(全スロット)。指定なければそのスロットのタイプからランダム。
    const type = (o.type && SLOT_TYPES[slot] && SLOT_TYPES[slot][o.type]) ? o.type : pick(TYPE_IDS[slot]);
    const tdef = SLOT_TYPES[slot][type];
    // 属性(武器のみ): o.element 指定(固有武器)優先。無ければレア別確率で抽選(なし=無属性)。
    let element = null;
    if (slot === 'weapon') {
      if (o.element && WEAPON_ELEMENTS.indexOf(o.element) >= 0) element = o.element;
      else if (Math.random() < (ELEMENT_CHANCE[rarity] || 0)) element = pick(WEAPON_ELEMENTS);
    }
    const eleMul = element ? ELEMENT_BASE_MUL : 1; // 属性付き=base減衰
    // base: タイプの main(武器=物攻/魔攻・防具=物防・アクセ=なし)×baseMul×属性減。
    const base = {};
    const mainKey = tdef.main;
    const baseMul = tdef.baseMul * eleMul;
    if (mainKey) {
      const fracTbl = slot === 'weapon' ? WEAPON_BASE_FRAC : ARMOR_BASE_FRAC;
      if (ds && ds.hp != null && fracTbl[rarity] != null) {
        base[mainKey] = Math.max(1, Math.round(ds.hp * fracTbl[rarity] * baseMul)); // 案イ: 敵HP連動×タイプ倍率×属性減
      } else {
        const [lo, hi] = BASE_RANGE[rarity];
        base[mainKey] = Math.max(1, Math.round(ri(lo, hi) * baseMul)); // フォールバック(固定値×タイプ倍率×属性減)
      }
    }
    // affixes: レアリティ別本数ぶん。重複 stat は避ける。タイプの bias で偏重抽選(全スロット)。
    const [clo, chi] = AFFIX_COUNT[rarity];
    const n = ri(clo, chi);
    const used = {};
    const affixes = [];
    for (let i = 0; i < n; i++) {
      const a = makeAffix(rarity, used, ds, tdef.bias);
      if (a) affixes.push(a);
    }
    const elePre = element ? ELEMENT_JP[element] : ''; // 属性接頭辞(例: 炎)
    return {
      id: 'eq_' + ++idSeq,
      slot,
      type, // スロット別タイプ(pencil/hoodie/ring 等)
      element, // 攻撃属性(fire/ice/thunder/dark/holy)。武器のみ・無属性は null
      name: RARITY_JP[rarity] + 'の' + elePre + tdef.noun, // 例: レアの炎マーカー / エピックのパーカー
      rarity,
      icon: slot + '_' + type, // タイプごと1アイコン(レアは枠で表現)。例: weapon_pencil / armor_hoodie / accessory_ring
      ilvl: o.stage != null ? o.stage : (o.ilvl != null ? o.ilvl : 0), // 案イ: ドロップ帯(数値の基準/表示/変換価値)
      base, // {atk:N} / {magic:N} / {def:N} / {} (accessory)
      affixes, // [{stat, value}]
      special: null, // 特殊効果スロット (アクセのロール変化等)
      unique: null, // 固有武器ID (神話ティアの名品。makeUnique で設定)
      locked: false, // お気に入りロック (付け替えSTEPで使用)
    };
  }

  function add(item) {
    items.push(item);
    emit();
    return item;
  }

  // 敵撃破時に呼ぶ: 確率判定で1個ドロップ→所持に追加し、その装備を返す(落ちなければ null)。
  function rollAndAddDrop(opts) {
    if (Math.random() >= DROP.rate) return null;
    return add(makeItem(opts));
  }

  // 金メイ友(loot)撃破時の格上ドロップ (STEP9-d): 確定で count 個、レアリティ抽選を boost 段
  // 上げて生成。9-a/9-c の makeItem を流用(レアリティ抽選だけ底上げ)。落とした装備の配列を返す。
  function dropFromGold(opts) {
    const o = opts || {};
    const dropped = [];
    // 案イ: rarityBoost(格上の"質") ＋ dropStats/stage(その帯の"数値") の両取り。独立軸なので二重取りで問題ない。
    for (let i = 0; i < GOLD_DROP.count; i++) {
      dropped.push(add(makeItem({ rarityBoost: GOLD_DROP.boost, dropStats: o.dropStats, stage: o.stage })));
    }
    return dropped;
  }

  // 固有武器を1本生成 (mythic ティアでステ生成 → 固有名/固有IDを上書き)。アイコンは weapon_<type>_mythic。
  function makeUnique(uid, dropStats, stage) {
    const u = UNIQUE_BY_ID[uid];
    if (!u) return null;
    const it = makeItem({ slot: 'weapon', type: u.type, rarity: 'mythic', element: u.element, dropStats, stage });
    it.name = u.name; // 固有名で上書き(属性接頭辞は付けない=固有名優先)
    it.unique = uid;
    return it;
  }
  // 現在所持(ストック＋装着)している固有IDの集合。唯一無二判定に使う(手放せば再入手可)。
  function ownedUniqueIds() {
    const s = new Set();
    for (const it of items) if (it.unique) s.add(it.unique);
    for (const k of SLOTS) if (equipped[k] && equipped[k].unique) s.add(equipped[k].unique);
    return s;
  }
  // ボス撃破時に呼ぶ: 未所持の固有武器から確率で1本ドロップ→所持に追加して返す(落ちなければ null)。
  function rollBossUnique(opts) {
    const o = opts || {};
    const owned = ownedUniqueIds();
    const pool = UNIQUE_WEAPONS.filter((u) => !owned.has(u.id));
    if (!pool.length || Math.random() >= BOSS_UNIQUE.rate) return null; // 全部所持 or 確率外れ
    return add(makeUnique(pick(pool).id, o.dropStats, o.stage));
  }

  // デバッグ: 各スロット×各レアリティを1個ずつ付与 (表示確認用)。
  function debugGrantAll() {
    for (const slot of SLOTS) for (const rarity of RARITIES) add(makeItem({ slot, rarity }));
    return items.length;
  }
  // デバッグ: プレイヤーのロール変化(special)アクセを付与 (装備タブで着脱してロール切替を確認)。
  // 冪等: 既に同じ special を持っていれば追加しない (起動のたびに増殖しない)。※本番の入手手段ではない。
  function debugGrantSpecial() {
    const have = new Set(items.concat(SLOTS.map((s) => equipped[s]).filter(Boolean))
      .map((it) => it.special).filter(Boolean));
    const defs = [
      { special: 'magic', name: '魔道の指輪(magic)' },
      { special: 'support', name: '守護の指輪(support)' },
    ];
    const made = [];
    for (const d of defs) {
      if (have.has(d.special)) continue;
      const it = makeItem({ slot: 'accessory', rarity: 'rare' });
      it.special = d.special;
      it.name = d.name;
      add(it);
      made.push(it);
    }
    return made;
  }

  // === 装着 / 付け替え / ロック (STEP9-b) ======================================
  // ストック・装着の両方から id で検索 (ツールチップ/ロックは装着中にも効く)。
  function byId(id) {
    const inStock = items.find((i) => i.id === id);
    if (inStock) return inStock;
    for (const s of SLOTS) if (equipped[s] && equipped[s].id === id) return equipped[s];
    return null;
  }
  // 装備中の武器の攻撃属性 (fire/ice/... or null)。game.js が player.element へ反映する。
  function weaponElement() { return (equipped.weapon && equipped.weapon.element) || null; }
  // 1個の base+affix を stat ごとに合算 (差分比較・ステータス加算の素)。
  function itemTotals(item) {
    const t = {};
    if (item) {
      for (const k in item.base) t[k] = (t[k] || 0) + item.base[k];
      for (const a of item.affixes) t[a.stat] = (t[a.stat] || 0) + a.value;
    }
    return t;
  }
  // 装着中の全装備の合算 (プレイヤーの素ステータスにこれを単純加算する)。
  function bonusTotals() {
    const t = {};
    for (const s of SLOTS) {
      const tt = itemTotals(equipped[s]);
      for (const k in tt) t[k] = (t[k] || 0) + tt[k];
    }
    return t;
  }
  // ストックの装備を該当スロットに装着。元の装着品はストックへ戻す。
  function equip(id) {
    const i = items.findIndex((x) => x.id === id);
    if (i < 0) return false;
    const it = items[i];
    items.splice(i, 1);
    if (equipped[it.slot]) items.push(equipped[it.slot]); // 旧装備はインベントリへ
    equipped[it.slot] = it;
    emit();
    return true;
  }
  // スロットを空に戻す (装備をストックへ)。
  function unequip(slot) {
    if (!equipped[slot]) return false;
    items.push(equipped[slot]);
    equipped[slot] = null;
    emit();
    return true;
  }
  // お気に入りロックの切替 (ストック/装着どちらの装備でも)。合成/変換の保護で効く。
  function toggleLock(id) {
    const it = byId(id);
    if (!it) return false;
    it.locked = !it.locked;
    emit();
    return it.locked;
  }

  // === 合成 / 経験値変換 (STEP9-c) ============================================
  // 合成・変換の素材になりうるのは「ストックにあり、ロックされていない」装備のみ。
  // 装着中(equipped)は items に無いので自動的に除外される (= うっかり溶かさない)。
  const rarityIndex = (r) => RARITIES.indexOf(r);
  function nextRarity(r) {
    const i = rarityIndex(r);
    return i >= 0 && i < LEGENDARY_IDX ? RARITIES[i + 1] : null; // legendary で打ち止め(mythic は合成で作れない=ボス限定)
  }
  function materials() {
    return items.filter((it) => !it.locked); // 非ロックのストックのみ
  }
  // 非ロック・ストックのレアリティ別個数。
  function countsByRarity() {
    const c = {};
    for (const r of RARITIES) c[r] = 0;
    for (const it of materials()) c[it.rarity]++;
    return c;
  }
  // そのレアが合成可能か (1段上がある & 非ロックが need 個以上)。
  function canFuse(rarity) {
    return !!nextRarity(rarity) && countsByRarity()[rarity] >= FUSE.need;
  }
  // 合成: 同レア need 個を消費 → 1段上のレアをランダム生成して追加。生成物を返す(不可なら null)。
  function fuse(rarity) {
    if (!canFuse(rarity)) return null;
    const mats = materials().filter((it) => it.rarity === rarity).slice(0, FUSE.need);
    for (const m of mats) { const i = items.indexOf(m); if (i >= 0) items.splice(i, 1); }
    const made = makeItem({ rarity: nextRarity(rarity) }); // slot/affix はドロップと同じ抽選
    items.push(made);
    emit();
    return made;
  }
  function xpForRarity(rarity) { return CONVERT_XP[rarity] || 0; }
  // 指定 id 群のうち「ストックにあり非ロック」を経験値化して消費。{count, xp} を返す。
  // (得た xp の付与は呼出側が game.awardEquipmentXp に渡す。equipment は game に依存しない)
  function convertIds(ids) {
    let count = 0, xp = 0;
    for (const id of ids) {
      const i = items.findIndex((x) => x.id === id && !x.locked); // 非ロックのみ
      if (i < 0) continue;
      xp += xpForRarity(items[i].rarity);
      items.splice(i, 1);
      count++;
    }
    if (count) emit();
    return { count, xp };
  }
  // 指定レアリティ「以下」(<=) の非ロック・ストック装備の id 一覧 (一括変換の対象)。
  function bulkIdsAtOrBelow(rarity) {
    const max = rarityIndex(rarity);
    return materials().filter((it) => rarityIndex(it.rarity) <= max).map((it) => it.id);
  }
  // 消費せず {count, xp} を見積もる (一括変換の確認表示用)。
  function previewIds(ids) {
    let count = 0, xp = 0;
    for (const id of ids) {
      const it = items.find((x) => x.id === id && !x.locked);
      if (it) { count++; xp += xpForRarity(it.rarity); }
    }
    return { count, xp };
  }

  // === セーブ/ロード ==========================================================
  function cloneItem(it) {
    if (!it) return null;
    return {
      id: it.id, slot: it.slot, type: it.type || null, element: it.element || null, name: it.name, rarity: it.rarity, icon: it.icon,
      ilvl: it.ilvl || 0, // ← 以前セーブ漏れしていたので明示追加
      base: Object.assign({}, it.base),
      affixes: (it.affixes || []).map((a) => ({ stat: a.stat, value: a.value })),
      special: it.special || null, unique: it.unique || null, locked: !!it.locked,
    };
  }
  function dumpState() {
    return {
      items: items.map(cloneItem),
      equipped: { weapon: cloneItem(equipped.weapon), armor: cloneItem(equipped.armor), accessory: cloneItem(equipped.accessory) },
      idSeq,
    };
  }
  function loadState(s) {
    if (!s) return;
    items.length = 0;
    for (const it of s.items || []) items.push(cloneItem(it));
    const eq = s.equipped || {};
    equipped.weapon = cloneItem(eq.weapon);
    equipped.armor = cloneItem(eq.armor);
    equipped.accessory = cloneItem(eq.accessory);
    if (typeof s.idSeq === 'number') idSeq = s.idSeq; // 連番継続
    emit();
  }

  global.Equipment = {
    RARITIES,
    RARITY_JP,
    RARITY_COLOR,
    SLOT_JP,
    SLOT_TYPES, // スロット別タイプ定義(UI: タイプ名/性能表示)
    ELEMENT_JP, // 属性の日本語(ツールチップ表示)
    typeName: (it) => (it && it.type && SLOT_TYPES[it.slot] && SLOT_TYPES[it.slot][it.type]) ? SLOT_TYPES[it.slot][it.type].noun : '',
    STAT_JP,
    PCT_STATS,
    DROP, // 確率(変数管理)を外から触れるよう公開
    iconPath: (key) => '../assets/equipment/' + key + '.png',
    SLOTS,
    rollRarity,
    makeItem,
    add,
    rollAndAddDrop,
    GOLD_DROP, // 金の格上ドロップ設定 (変数管理)
    dropFromGold, // 金メイ友撃破時の格上ドロップ → 落とした装備配列
    rollBossUnique, // ボス撃破時: 未所持の固有武器(神話)を確率ドロップ → 装備 or null
    makeUnique, // 固有武器を1本生成(デバッグ/確定入手用)
    UNIQUE_WEAPONS, // 固有武器テーブル(表示/デバッグ用)
    weaponElement, // 装備中武器の攻撃属性(player.element 反映用)
    debugGrantAll,
    debugGrantSpecial, // デバッグ: special(ロール変化)アクセを付与 (冪等)
    list: () => items.slice(), // 未装着のストック
    count: () => items.length,
    byId,
    // 装着 / 付け替え / ロック / ステータス合算 (STEP9-b)
    equip,
    unequip,
    toggleLock,
    getEquipped: (slot) => equipped[slot] || null,
    equippedList: () => SLOTS.map((s) => equipped[s]).filter(Boolean),
    itemTotals,
    bonusTotals, // 装着中の全装備合算 → プレイヤー素ステに加算
    dumpState, // セーブ用
    loadState, // ロード用
    // 合成 / 経験値変換 (STEP9-c)
    FUSE,
    CONVERT_XP,
    nextRarity,
    rarityIndex,
    countsByRarity, // 非ロック・ストックのレア別個数
    canFuse,
    fuse, // 同レア need 個 → 1段上1個 (生成物を返す)
    xpForRarity,
    convertIds, // 指定idを変換 → {count, xp}
    bulkIdsAtOrBelow, // 指定レア以下の非ロック・ストック id
    previewIds, // 消費せず {count, xp} 見積もり
    onChange: (fn) => listeners.push(fn),
  };
})(window);
