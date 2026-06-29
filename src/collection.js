/* TBH - collection / party data layer
 *
 *  - 種族マスター (species master): one row per species (accmarl here; the rest are
 *    registered from game.js). Whole roster is collectible.
 *  - 入手個体 (owned individual): one per recruit, with a sequential No., IVs, rank,
 *    level and (future) passive slots. Same species can be recruited many times
 *    (every shardsNeeded カケラ → another individual).
 *  - 編成: individuals are deployed to the party (max PARTY_MAX); slots are numbered
 *    and the party renders 若い順 (lowest No. first / front).
 *  - 遭遇記録: a species only appears in the 図鑑 once it's been encountered.
 *  - ドロップ: defeating a foe drops a カケラ, or rarely a "〇〇の玉" (instant recruit).
 */
(function (global) {
  const PARTY_MAX = 5; // 編成枠 (must match game.js)
  const SWITCH_COOLDOWN_MS = 6000; // 編成の切り替えクールタイム (戦闘中のみ)

  const SPECIES = [
    {
      id: 'accmarl',
      name: '黒スライム',
      silhouette: 'slime',
      sprite: 'accmarl',
      // 設計書タグ (後から割り振る器)。値は将来差し替え予定。
      family: 'slime', // 系統: slime/tentacle/eye/golem/crystal/undead/beast/modern/sweets/angel ...
      role: 'physical', // ロール: wall/physical/ailment/tank/support/magic/allround
      box: 'assault', // 箱・性格: heavy/assault/curse/bombard/decisive/support/allround
      skillType: 'charge', // 固有技: orb/charge/flurry/ult/field
      rarity: 2,
      base: { hp: 44, atk: 8, def: 3, spd: 10 },
      shardsNeeded: 10,
      // 特殊ボーナス敵フラグ (金銀メイ友のみ true。実挙動は後STEP)
      isBonusEnemy: false,
      bonusType: null,
      fleeing: false,
      noDirectAttack: false,
      thumb: '../assets/thumbs/accmarl.png',
      desc: '夜にうまれた小さなスライム。カケラを集めると仲間になる。ぷにぷに。',
    },
  ];
  const speciesById = (id) => SPECIES.find((s) => s.id === id) || null;

  // === 設計書タグの正規語彙 (enum) =============================================
  // family は17系統に固定 (tentacle を廃止し aquatic へ統合)。role/box/skillType はこれまで
  // コメントで定義していた語彙を同じ形でコード化 (語彙は不変)。registerSpecies が
  // 範囲外の値を警告し、表記ゆれ (タイポ等) を検出する。挙動には影響しない。
  const FAMILIES = [
    'slime', 'beast', 'plant', 'spore', 'insect', 'undead', 'sweets', 'golem', 'aquatic',
    'crystal', 'eye', 'object', 'demon', 'ghost', 'dragon', 'angel', 'bird',
  ];
  const ROLES = ['wall', 'physical', 'ailment', 'tank', 'support', 'magic', 'allround'];
  const BOXES = ['heavy', 'assault', 'curse', 'bombard', 'decisive', 'support', 'allround'];
  const SKILL_TYPES = ['orb', 'charge', 'flurry', 'ult', 'field'];
  const TAG_ENUMS = { family: FAMILIES, role: ROLES, box: BOXES, skillType: SKILL_TYPES };

  // null/未設定はスキップ。範囲外の値だけ警告 (エラーで止めず、開発時に気付ける形)。
  function validateTags(spec) {
    for (const k of Object.keys(TAG_ENUMS)) {
      const v = spec[k];
      if (v != null && TAG_ENUMS[k].indexOf(v) < 0) {
        console.warn(
          '[Collection] ' + (spec.id || '?') + ': 範囲外の ' + k + ' "' + v +
          '" — 許可値: ' + TAG_ENUMS[k].join(' / ')
        );
      }
    }
  }

  function registerSpecies(spec) {
    if (!spec || !spec.id || speciesById(spec.id)) return;
    validateTags(spec); // 設計書タグの語彙チェック (範囲外なら警告)
    SPECIES.push({
      id: spec.id,
      name: spec.name || spec.id,
      silhouette: spec.silhouette || 'misc',
      sprite: spec.sprite || spec.id,
      // 設計書タグ (器のみ)。渡されなければ null。挙動には一切使わない。
      family: spec.family || null, // 系統 (slime / tentacle / eye / golem / crystal ...)
      role: spec.role || null, // wall / physical / ailment / tank / support / magic / allround
      box: spec.box || null, // 箱・性格 (heavy / assault / curse / bombard / decisive / support / allround)
      skillType: spec.skillType || null, // 固有技 (orb / charge / flurry / ult / field)
      rarity: spec.rarity || 1,
      base: spec.base || { hp: 40, atk: 8, def: 3, spd: 10 },
      shardsNeeded: spec.shardsNeeded || 10,
      // 特殊ボーナス敵フラグ (器のみ; 渡されなければ false/null)。挙動は後STEPで実装。
      isBonusEnemy: !!spec.isBonusEnemy, // 特殊ボーナス敵か
      bonusType: spec.bonusType || null, // 'loot' (格上装備) / 'exp' (経験値ボーナス)
      fleeing: !!spec.fleeing, // 一定時間で逃走する
      noDirectAttack: !!spec.noDirectAttack, // 直接攻撃せず後方に陣取る
      thumb: spec.thumb || '../assets/thumbs/' + spec.id + '.png',
      desc: spec.desc || '',
    });
    if (!(spec.id in shards)) shards[spec.id] = 0;
    if (!(spec.id in released)) released[spec.id] = false;
  }
  for (const s of SPECIES) validateTags(s); // 初期 species (accmarl) も検証

  // === owned individuals ======================================================
  // 個体値: 基本 ±20%。高レアほど下限/上限を底上げ(上振れしやすい)。上限はクランプ。
  // RARITY_GRANT は後方で定義されるが、rollIv は実行時(makeIndividual)に呼ばれるので参照可。
  function rollIv(rarity) {
    const lift = (Math.max(1, rarity || 1) - 1) * RARITY_GRANT.ivPerRarity;
    return Math.min(RARITY_GRANT.ivCap, 0.8 + lift + Math.random() * 0.4);
  }
  function rankFromIvs(ivs) {
    const avg = (ivs.hp + ivs.atk + ivs.def + ivs.spd) / 4;
    if (avg >= 1.1) return '優';
    if (avg >= 0.97) return '良';
    return '並';
  }
  let uidSeq = 0;
  let numSeq = 0;
  function makeIndividual(speciesId) {
    const sp = speciesById(speciesId);
    const rarity = (sp && sp.rarity) || 1;
    const ivs = { hp: rollIv(rarity), atk: rollIv(rarity), def: rollIv(rarity), spd: rollIv(rarity) }; // 高レアは上振れ
    return {
      uid: 'ind_' + ++uidSeq,
      num: ++numSeq, // 取得順の通し番号 (若い順表示に使う)
      speciesId,
      ivs,
      rank: rankFromIvs(ivs),
      level: 1,
      xp: 0, // 蓄積経験値 (このレベル内の進捗)
      skillStage: 1,
      passives: rollPassives(sp && sp.box, rarity), // 系統親和×レアリティで付与 (8-e)
      locked: false, // お気に入りロック (継承素材から保護)
    };
  }

  // === 経験値・レベル・成長 ====================================================
  const LEVEL = {
    capMul: 3.0, // 成長の上限: レベル∞で base の何倍まで伸びるか (キャップ漸近)
    levelHalf: 12, // +この レベルでキャップの半分に到達 (漸近の速さ; 大=ゆっくり)
    xpBase: 20, // Lv1→2 の必要経験値
    xpExp: 1.5, // 必要経験値の伸び (level^xpExp で増える)
  };
  const EXP = { base: 5, perRarity: 6 }; // 敵1体の付与経験値 = base + rarity*perRarity

  // === パッシブ (STEP8-a: 器＋段1〜2の数値効果) ================================
  // 各個体のパッシブ4枠に入る「系統＋段(1/2)」。8系統。段2は段1より強い。加算値/倍率は
  // ここで一元管理(調整しやすい)。stats=9種ステへの直加算 [段1,段2]。special=メカニクス係数
  // (1+合算 で倍率化): erode=状態異常の強度/持続 / grace=回復・支援量 / greed=ドロップ/欠片。
  // 5系統(剛力/鉄壁/頑健/俊敏/痛打)は9種ステへ直反映。蝕み/慈雨/強欲は対応メカニクスへ反映
  // (薄い箇所は数値だけ保持。本格化は段3〜4)。
  // name/short は「表示名」マッピング (プレイヤーに見える名前)。内部キー(power 等)は不変。
  // stats/special = ★1/★2 の数値効果 [★1,★2]。★3 で値は据え置き(★2と同値を継続: passiveBonus
  // が tier を2でクランプ)、加えて t3 の「条件・複合効果」が乗る。t3 = ★3効果の説明＋効果量
  // (8-c)。効果量は変数管理。★3の実処理は game.js が t3 のパラメータを読んで行う(分岐は1箇所)。
  // t4 = ★4「場効果」(8-d。オーラ/フィールド/トリガー)。常時効果はユーティリティ中心で常時%火力に
  // しない(設計の歯止め)。効果量・範囲は控えめスタート。game.js が t4 パラメータを読んで展開する。
  const PASSIVE_DEFS = {
    power: { name: 'フルパワー', short: 'フ', stats: { atk: [4, 10] }, // 攻撃力↑
      t3: { text: '連続ヒットでダメージUP(最大+60%)', perHit: 0.08, max: 0.6, window: 2.0 },
      t4: { text: '攻撃時、足元に衝撃波(周囲の敵を追撃)', radius: 40, dmgFrac: 0.5, cd: 0.8 } },
    guard: { name: 'てっぺき', short: 'て', stats: { def: [3, 8] }, // 物理防御↑
      t3: { text: '被ダメ-15% ／ 防御の50%を攻撃に加算', cut: 0.15, convFrac: 0.5 },
      t4: { text: '周囲に防御フィールド(範囲内の味方の被ダメ-20%)', radius: 58, cut: 0.2 } },
    vigor: { name: 'タフ', short: 'タ', stats: { hp: [30, 80] }, // 最大HP↑
      t3: { text: 'HP30%以下で被ダメ-35% ＋ 小回復', loHp: 0.3, cut: 0.35, regenPerSec: 0.01 },
      t4: { text: 'HP30%以下で自動バリア(短時間 被ダメ大幅減)', loHp: 0.3, cut: 0.6, dur: 2.5, cd: 10 } },
    swift: { name: 'はやあし', short: 'は', stats: { atkSpd: [2, 5], moveSpd: [1, 2] }, // 攻撃速度(+移動)↑
      t3: { text: '8秒ごとに3秒 加速(攻撃/移動UP)', period: 8, dur: 3, haste: 1.7, moveMul: 1.4 },
      t4: { text: '周囲に加速フィールド(範囲内の味方の攻撃/移動UP)', radius: 58, haste: 1.3, moveMul: 1.25 } },
    crit: { name: 'ねらいうち', short: 'ね', stats: { critRate: [4, 10], critDmg: [15, 40] }, // クリ率/倍率↑
      t3: { text: 'クリ時にHPを5%回復', healFrac: 0.05 },
      t4: { text: 'クリ時に小範囲の爆発(誘爆)', radius: 38, dmgFrac: 0.9 } },
    erode: { name: 'しんしょく', short: 'し', special: { erode: [0.25, 0.6] }, // 状態異常の強度/持続↑
      t3: { text: '状態異常中の敵への与ダメ+30%', bonus: 0.3 },
      t4: { text: '状態異常の敵を倒すと鈍足の雲が周囲へ伝播', radius: 46, dur: 2.5, mul: 0.5 } },
    grace: { name: 'ちりょう', short: 'ち', special: { grace: [0.25, 0.6] }, // 回復・支援量↑
      t3: { text: '回復エリアの持続+50% ／ 範囲+30%', durMul: 1.5, radiusMul: 1.3 },
      t4: { text: '周囲に回復オーラ(範囲内の味方を継続回復)', radius: 58, hps: 4 } },
    greed: { name: 'ハイラック', short: 'ハ', special: { greed: [0.2, 0.5] }, // ドロップ/欠片↑
      t3: { text: '撃破時15%で追加ドロップ', extraRate: 0.15 },
      t4: { text: 'ファームオーラ(撃破時の追加ドロップ率UP)', radius: 58, extraRate: 0.35 } },
  };
  // 段(内部数値 1/2/3/4)の表示ラベル。「段N」→「★N」。内部数値は不変、表示だけ★に。
  function passiveTierLabel(tier) {
    return '★' + Math.max(1, tier || 1);
  }
  // 採用中(equipped)パッシブのうち指定段以上の系統フラグを返す。効果は累積(★4は★3条件効果も継続)。
  function passiveTierFlags(passives, minTier) {
    const f = {};
    if (!passives) return f;
    for (const p of passives) {
      if (!p || !p.family || p.equipped === false) continue;
      if ((p.tier || 1) >= minTier) f[p.family] = true;
    }
    return f;
  }
  function passiveTier3(passives) { return passiveTierFlags(passives, 3); } // ★3条件効果フラグ(★4含む)
  function passiveTier4(passives) { return passiveTierFlags(passives, 4); } // ★4場効果フラグ
  // パッシブ効果の表示用ラベル (UIで「どんな効果か」を見せる)。
  const PASSIVE_STAT_LABEL = {
    atk: '攻撃力', def: '物理防御', hp: '最大HP', magic: '魔攻', magicRes: '魔防',
    moveSpd: '移動速度', atkSpd: '攻撃速度', critRate: 'クリ率', critDmg: 'クリダメージ',
  };
  const PASSIVE_SPECIAL_LABEL = { erode: '状態異常 強度/持続', grace: '回復・支援量', greed: 'ドロップ・欠片' };
  // 指定ファミリーの段(1|2)効果を「攻撃力 +10」のような文字列にする。critRate/special は % 付き。
  function passiveEffectAt(family, tier) {
    const def = PASSIVE_DEFS[family];
    if (!def) return '';
    if ((tier || 1) >= 4 && def.t4) return def.t4.text; // ★4 = 場効果の説明
    if ((tier || 1) >= 3 && def.t3) return def.t3.text; // ★3 = 条件・複合効果の説明
    const ti = Math.max(1, Math.min(2, tier || 1)) - 1;
    const parts = [];
    if (def.stats) for (const k in def.stats) {
      const v = def.stats[k][ti];
      parts.push(PASSIVE_STAT_LABEL[k] + ' +' + v + (k === 'critRate' || k === 'critDmg' ? '%' : ''));
    }
    if (def.special) for (const k in def.special) {
      parts.push(PASSIVE_SPECIAL_LABEL[k] + ' +' + Math.round(def.special[k][ti] * 100) + '%');
    }
    return parts.join(' / ');
  }
  const PASSIVE_SLOTS = 4; // 採用できる枠数 (4 < 欲しい数: ここが取捨選択になる)

  // === STEP8-e: 系統親和マップ (解放時パッシブ付与の精密化。1箇所集約・全て変数管理) ======
  // 箱(性格)→ 得意(主/副)。floor=共通の床(どの箱でも薄く)。weights=1枠ごとに「得意/床/箱外」の
  // どの母集団から引くかの比率。歯止め: 得意=厚いが箱外も残す(一本道にしない)・床は薄く・万能は抑える。
  const ALL_FAMILIES = ['power', 'guard', 'vigor', 'swift', 'crit', 'erode', 'grace', 'greed'];
  const AFFINITY = {
    spec: { // 箱→得意(主/副)。allround は得意を持たず全般から薄く広く(看板レアの幅)
      heavy: { primary: 'guard', secondary: 'vigor' }, // 重装
      assault: { primary: 'power', secondary: 'swift' }, // 突撃
      curse: { primary: 'erode', secondary: 'vigor' }, // 呪術
      bombard: { primary: 'power', secondary: 'swift' }, // 砲撃
      decisive: { primary: 'crit', secondary: 'power' }, // 決戦
      support: { primary: 'grace', secondary: 'greed' }, // 補助
    },
    floor: ['power', 'greed'], // 共通の床 (薄い攻撃・薄いドロップ)
    weights: { spec: 0.60, floor: 0.16, off: 0.24 }, // 専門箱: 得意が厚い・床/箱外は薄く残す
    allroundWeights: { spec: 0.42, floor: 0.16, off: 0.42 }, // 万能: 得意(全般)を薄め箱外と同程度
    primaryShare: 0.65, // 得意枠での 主:副 比率
    count: { min: 1, max: 2 }, // ★1基準の付与数 (レアリティで増えうる)
  };
  // レアリティ補正 (高レアほど: 高段が出やすい / 付与数が多い / 個体値が上振れ)。全て変数管理。
  const RARITY_GRANT = {
    tierPerRarity: 0.11, // レア1段ごとの段アップ基礎確率
    offTierMul: 0.35, // 床/箱外は段アップしにくい
    allroundTierMul: 0.6, // 万能は段の出やすさを抑える(住み分け)
    tierStep: 0.42, // 次段へ進むたび確率を逓減(★3★4は急減)
    offMaxTier: 2, // 非得意(床/箱外)は★2が上限
    countPerRarity: 0.20, // レア1段ごとの追加枠抽選確率
    countStep: 0.5, // 追加枠が増えるたび逓減
    ivPerRarity: 0.03, // レア1段ごとに個体値の下限/上振れを底上げ
    ivCap: 1.35, // 個体値の上限クランプ
  };
  const INHERIT = { need: 2, maxTier: 4 }; // 昇華: 同パッシブ個体を need 体消費で段+1 / 上限段 (8-dで★4=最終まで解禁)

  // パッシブ1個 = { family, tier(1|2), equipped(枠採用中か) }。個体は「持っているパッシブの
  // 一覧(プール)」を passives 配列に持ち、そのうち equipped=true の最大4つだけがステに乗る。
  // 旧8-a形式(4枠 [null|{family,tier}]) も正規化して取り込む(equipped 既定 true)。
  function normalizePassives(arr) {
    const pool = [];
    let eq = 0;
    for (const p of arr || []) {
      if (!p || !p.family || !PASSIVE_DEFS[p.family]) continue;
      const on = p.equipped !== false && eq < PASSIVE_SLOTS; // 4枠を超える採用は外す
      if (on) eq++;
      pool.push({ family: p.family, tier: Math.max(1, Math.min(4, p.tier || 1)), equipped: on }); // 段は最大★4まで保持
    }
    return pool;
  }
  function countEquipped(ind) {
    return ((ind && ind.passives) || []).reduce((n, p) => n + (p && p.equipped ? 1 : 0), 0);
  }

  // パッシブ集計。9種ステへの加算とメカニクス係数(生の合算)を返す。プール配列(equipped 判定)
  // でも、旧4枠配列(プレイヤー側 [null|{family,tier}]、equipped 無し=採用扱い)でも受け付ける。
  function passiveBonus(passives) {
    const b = { hp: 0, atk: 0, def: 0, magic: 0, magicRes: 0, moveSpd: 0, atkSpd: 0, critRate: 0, critDmg: 0, erode: 0, grace: 0, greed: 0 };
    if (!passives) return b;
    for (const p of passives) {
      if (!p || !p.family) continue;
      if (p.equipped === false) continue; // 採用していないパッシブはステに乗らない
      const def = PASSIVE_DEFS[p.family];
      if (!def) continue;
      const ti = Math.max(1, Math.min(2, p.tier || 1)) - 1; // 0=段1 / 1=段2
      if (def.stats) for (const k in def.stats) b[k] += def.stats[k][ti] || 0;
      if (def.special) for (const k in def.special) b[k] += def.special[k][ti] || 0;
    }
    return b;
  }

  // 1枠ぶんのファミリーを親和マップから抽選。used で系統の重複を回避。返り値 {family, specialist}。
  function rollFamily(box, used) {
    const spec = AFFINITY.spec[box];
    const isAllround = !spec; // 得意未定義(allround 等)は全般から広く
    const w = isAllround ? AFFINITY.allroundWeights : AFFINITY.weights;
    const r = Math.random() * (w.spec + w.floor + w.off);
    let family, specialist = false;
    if (r < w.spec) { // 得意母集団
      specialist = true;
      family = isAllround ? ALL_FAMILIES[Math.floor(Math.random() * ALL_FAMILIES.length)]
        : (Math.random() < AFFINITY.primaryShare ? spec.primary : spec.secondary);
    } else if (r < w.spec + w.floor) { // 床 (どの箱でも薄く)
      family = AFFINITY.floor[Math.floor(Math.random() * AFFINITY.floor.length)];
    } else { // 箱外 (代替ルートを残す)
      family = ALL_FAMILIES[Math.floor(Math.random() * ALL_FAMILIES.length)];
    }
    if (used.has(family)) { // 重複回避: 未使用から代替 (得意に当たれば得意扱い)
      const free = ALL_FAMILIES.filter((f) => !used.has(f));
      if (!free.length) return null;
      family = free[Math.floor(Math.random() * free.length)];
      specialist = !isAllround && spec && (family === spec.primary || family === spec.secondary);
    }
    return { family, specialist };
  }

  // レアリティに応じて付与段を抽選。得意ほど高段が出やすい(低レア=★1中心 / 高レア=高段の芽)。
  // 非得意(床/箱外)は★2が上限。万能は段の出やすさを抑える(住み分け)。
  function rollGrantTier(rarity, specialist, isAllround) {
    let chance = (Math.max(1, rarity || 1) - 1) * RARITY_GRANT.tierPerRarity;
    if (!specialist) chance *= RARITY_GRANT.offTierMul;
    if (isAllround) chance *= RARITY_GRANT.allroundTierMul;
    const cap = specialist ? 4 : RARITY_GRANT.offMaxTier;
    let tier = 1;
    for (let t = 2; t <= cap; t++) {
      if (Math.random() < chance) { tier = t; chance *= RARITY_GRANT.tierStep; } else break;
    }
    return tier;
  }

  // 付与数: ★1基準 1〜2 + 高レアの追加枠 (上限=枠数)。高レアほど「複数パッシブ素体」になる。
  function rollGrantCount(rarity) {
    const span = AFFINITY.count.max - AFFINITY.count.min + 1;
    let n = AFFINITY.count.min + Math.floor(Math.random() * span);
    let chance = (Math.max(1, rarity || 1) - 1) * RARITY_GRANT.countPerRarity;
    while (n < PASSIVE_SLOTS && Math.random() < chance) { n++; chance *= RARITY_GRANT.countStep; }
    return n;
  }

  // 解放時のパッシブ付与 (親和マップ × レアリティ)。8-b の簡易対応を置き換え。
  function rollPassives(box, rarity) {
    const isAllround = !AFFINITY.spec[box];
    const n = rollGrantCount(rarity);
    const used = new Set();
    const out = [];
    for (let k = 0; k < n; k++) {
      const pick = rollFamily(box, used);
      if (!pick) break;
      used.add(pick.family);
      out.push({ family: pick.family, tier: rollGrantTier(rarity, pick.specialist, isAllround), equipped: out.length < PASSIVE_SLOTS });
    }
    return out;
  }

  // === パッシブ プール操作 (取捨選択) =========================================
  // 枠の採用/解除。採用は4枠まで。空き枠が無いと採用できない(外してから採用する)。
  function setPassiveEquipped(uid, index, on) {
    const ind = indByUid(uid);
    if (!ind || !ind.passives || !ind.passives[index]) return false;
    if (on && !ind.passives[index].equipped && countEquipped(ind) >= PASSIVE_SLOTS) return false;
    ind.passives[index].equipped = !!on;
    emit();
    return true;
  }
  // プールから1個を破棄 (取捨選択: 要らないパッシブを捨てる)。
  function removePassive(uid, index) {
    const ind = indByUid(uid);
    if (!ind || !ind.passives || !ind.passives[index]) return false;
    ind.passives.splice(index, 1);
    emit();
    return true;
  }
  // デバッグ/付与用: プールに1個追加 (空き枠があれば採用)。
  function grantPassive(uid, family, tier) {
    const ind = indByUid(uid);
    if (!ind || !PASSIVE_DEFS[family]) return false;
    if (!ind.passives) ind.passives = [];
    ind.passives.push({ family, tier: Math.max(1, Math.min(2, tier || 1)), equipped: countEquipped(ind) < PASSIVE_SLOTS });
    emit();
    return true;
  }

  // === お気に入りロック (継承素材から保護) ====================================
  function isLocked(uid) { const i = indByUid(uid); return !!(i && i.locked); }
  function toggleLock(uid) {
    const i = indByUid(uid);
    if (!i) return false;
    i.locked = !i.locked;
    emit();
    return i.locked;
  }

  // === 継承昇華 (ダブり個体を素材に段上げ) ====================================
  // 継承素材になれる個体 = 対象以外で、指定ファミリーのパッシブを(採用/未採用問わず)持ち、
  // ロックされておらず、編成中(deployed)でもないもの。誤って大事な個体を消さない保護。
  function inheritMaterialUids(targetUid, family) {
    return individuals
      .filter((i) => i.uid !== targetUid && !i.locked && deployed.indexOf(i.uid) < 0 &&
        (i.passives || []).some((p) => p && p.family === family))
      .map((i) => i.uid);
  }
  // 継承素材の候補を表示用情報つきで返す (サムネ/名前/レベル)。誰が素材になるか見せる用。
  function inheritMaterialList(targetUid, family) {
    return inheritMaterialUids(targetUid, family).map((uid) => {
      const i = indByUid(uid);
      const sp = i && speciesById(i.speciesId);
      return { uid, num: i ? i.num : 0, level: i ? i.level : 1, name: sp ? sp.name : (i ? i.speciesId : uid), thumb: sp ? sp.thumb : '' };
    });
  }
  // 対象個体の各パッシブについて、昇華の可否情報を返す(UI用)。
  function inheritInfo(uid) {
    const ind = indByUid(uid);
    if (!ind || !ind.passives) return [];
    return ind.passives.map((p, index) => {
      const mats = inheritMaterialUids(uid, p.family);
      const atMax = p.tier >= INHERIT.maxTier; // 段2=頭打ち(段3効果は未実装=8-c)
      return {
        index, family: p.family, tier: p.tier, equipped: !!p.equipped,
        name: PASSIVE_DEFS[p.family] ? PASSIVE_DEFS[p.family].name : p.family,
        effectNow: passiveEffectAt(p.family, p.tier),
        effectNext: atMax ? '' : passiveEffectAt(p.family, p.tier + 1),
        matCount: mats.length, need: INHERIT.need, atMax,
        canUpgrade: !atMax && mats.length >= INHERIT.need,
      };
    });
  }
  // 昇華実行: 対象個体の index のパッシブを段+1。段上限/素材不足ならfalse。
  // materialUids 指定があればそれを消費(対象ファミリーの有効素材のみ)、無ければ先頭から need 体。
  // 成功時、素材を消費(individuals から削除)して emit。
  function inheritUpgrade(uid, index, materialUids) {
    const ind = indByUid(uid);
    if (!ind || !ind.passives || !ind.passives[index]) return { ok: false, reason: 'なし' };
    const p = ind.passives[index];
    if (p.tier >= INHERIT.maxTier) return { ok: false, reason: '★' + INHERIT.maxTier + ' が最大段 (これ以上は昇華できません)' };
    const eligible = inheritMaterialUids(uid, p.family);
    let consume;
    if (materialUids && materialUids.length) {
      consume = materialUids.filter((m) => eligible.indexOf(m) >= 0); // 有効素材だけ採用
      if (consume.length < INHERIT.need) return { ok: false, reason: '素材不足' };
      consume = consume.slice(0, INHERIT.need);
    } else {
      if (eligible.length < INHERIT.need) return { ok: false, reason: '素材不足' };
      consume = eligible.slice(0, INHERIT.need);
    }
    for (const muid of consume) {
      const k = individuals.findIndex((i) => i.uid === muid);
      if (k >= 0) individuals.splice(k, 1);
    }
    p.tier += 1;
    emit();
    return { ok: true, family: p.family, tier: p.tier, consumed: consume.length };
  }

  // === 9種ステータス: ロール別テンプレで自動算出 =================================
  // 79体すべてに手で設定せず、role に応じたテンプレ(係数)× レアリティ補正 × レベル成長 ×
  // 個体値 から9種を算出する。テンプレ/補正を変えれば全キャラの傾向が変わる(1箇所集約)。
  // 9種: hp / atk(物理攻) / def(物理防) / magic(魔攻) / magicRes(魔防) / moveSpd(移動) /
  //      atkSpd(攻撃頻度) / critRate(クリ率%) / critDmg(クリ倍率%)。
  // knockback は game.js の kbPower/kbMul(移動の重さ)で管理し、ここでは二重に持たない。
  const STAT_BASE = { hp: 40, atk: 8, def: 4, magic: 8, magicRes: 4, moveSpd: 10, atkSpd: 10 };
  // ロール別の傾向係数。critRate/critDmg は係数でなく実値(%)。
  const ROLE_TEMPLATE = {
    physical: { hp: 1.0, atk: 1.3, def: 1.1, magic: 0.4, magicRes: 0.8, moveSpd: 1.05, atkSpd: 1.0, critRate: 5, critDmg: 150 },
    magic: { hp: 0.85, atk: 0.5, def: 0.75, magic: 1.45, magicRes: 1.15, moveSpd: 1.0, atkSpd: 0.95, critRate: 5, critDmg: 150 },
    tank: { hp: 1.5, atk: 0.75, def: 1.5, magic: 0.5, magicRes: 1.2, moveSpd: 0.8, atkSpd: 0.9, critRate: 3, critDmg: 150 },
    wall: { hp: 1.65, atk: 0.6, def: 1.65, magic: 0.5, magicRes: 1.35, moveSpd: 0.75, atkSpd: 0.85, critRate: 3, critDmg: 150 },
    ailment: { hp: 1.05, atk: 0.9, def: 0.95, magic: 0.95, magicRes: 1.05, moveSpd: 1.0, atkSpd: 1.0, critRate: 5, critDmg: 150 },
    support: { hp: 1.05, atk: 0.6, def: 0.9, magic: 0.8, magicRes: 1.05, moveSpd: 1.0, atkSpd: 1.0, critRate: 5, critDmg: 150 },
    allround: { hp: 1.25, atk: 1.15, def: 1.15, magic: 1.15, magicRes: 1.15, moveSpd: 1.1, atkSpd: 1.05, critRate: 8, critDmg: 160 },
  };
  const RARITY_STAT_MUL = 0.12; // レアリティ1段ごとに基礎値 +12% (高レアほど全体に高め)
  // レベルによる基礎ステータス倍率。Lv1=1.0、レベルが上がるほどキャップ(capMul)へ漸近。
  function levelMul(level) {
    const f = 1 - 1 / (1 + (Math.max(1, level) - 1) / LEVEL.levelHalf); // 0→1 に漸近
    return 1 + (LEVEL.capMul - 1) * f;
  }
  // level → level+1 に必要な経験値
  function xpNeed(level) {
    return Math.round(LEVEL.xpBase * Math.pow(Math.max(1, level), LEVEL.xpExp));
  }
  // 敵(species id)を倒した時に入る経験値。レアなほど多い。
  function expValueFor(id) {
    const s = speciesById(id);
    const r = s ? s.rarity || 1 : 1;
    return EXP.base + r * EXP.perRarity;
  }
  // 個体に経験値を与え、必要なだけレベルアップする。上がったレベル数を返す。
  function gainExp(ind, amount) {
    if (!ind || amount <= 0) return 0;
    ind.xp += amount;
    let gained = 0;
    while (ind.xp >= xpNeed(ind.level)) {
      ind.xp -= xpNeed(ind.level);
      ind.level += 1;
      gained += 1;
    }
    return gained;
  }
  // 編成中の全個体に経験値を分配。レベルアップした個体の uid 配列を返す (戦闘側で
  // ステータス再計算/演出に使う)。変化があれば emit して図鑑/仲間タブを更新。
  function awardDeployedExp(amount) {
    const leveled = [];
    for (const uid of deployed) {
      const ind = indByUid(uid);
      if (ind && gainExp(ind, amount) > 0) leveled.push(uid);
    }
    emit();
    return leveled;
  }

  // 9種ステータスをロール別テンプレから算出。base(係数)× レアリティ補正 × レベル成長 ×
  // 個体値。個体値は4種(hp/atk/def/spd)なので、magic は atk、magicRes は def、moveSpd/atkSpd
  // は spd の個体値を流用する(同種でも個体差が出る)。hp/atk/def/magic/magicRes はレベルで成長
  // (キャップ漸近)、moveSpd/atkSpd はレベル非依存(移動・攻撃頻度をレベルで破綻させない)。
  function statsOf(ind) {
    const sp = speciesById(ind.speciesId);
    const role = (sp && sp.role) || 'physical';
    const tpl = ROLE_TEMPLATE[role] || ROLE_TEMPLATE.physical;
    const rmul = 1 + (((sp && sp.rarity) || 1) - 1) * RARITY_STAT_MUL;
    const m = levelMul(ind.level || 1);
    const iv = ind.ivs;
    const g = (key, useLevel, ivv) =>
      Math.round(STAT_BASE[key] * tpl[key] * rmul * (useLevel ? m : 1) * (ivv == null ? 1 : ivv));
    // パッシブ4枠の加算/係数を合算 (素ステ + パッシブ)。装備はメインのみなのでここでは乗せない。
    const pb = passiveBonus(ind.passives);
    const t3 = passiveTier3(ind.passives); // ★3条件効果のフラグ(戦闘側で使用)
    let atk = g('atk', true, iv.atk) + pb.atk; // 物理攻撃力
    const def = g('def', true, iv.def) + pb.def; // 物理防御力
    // てっぺき★3: 防御の一部を攻撃へ還元 (派生ステ。tooltip/戦闘で同じ値になるようここで合算)。
    if (t3.guard && PASSIVE_DEFS.guard.t3) atk += Math.round(def * PASSIVE_DEFS.guard.t3.convFrac);
    return {
      hp: g('hp', true, iv.hp) + pb.hp,
      atk: atk,
      def: def,
      magic: g('magic', true, iv.atk) + pb.magic, // 魔法攻撃力
      magicRes: g('magicRes', true, iv.def) + pb.magicRes, // 魔法耐性
      moveSpd: g('moveSpd', false, iv.spd) + pb.moveSpd, // 移動速度 (レベル非依存)
      atkSpd: g('atkSpd', false, iv.spd) + pb.atkSpd, // 攻撃頻度 (レベル非依存; クールタイムに対応)
      critRate: tpl.critRate + pb.critRate, // クリティカル率(%)
      critDmg: tpl.critDmg + pb.critDmg, // クリティカル倍率(%。150=1.5倍)
      // メカニクス係数 (1+合算)。erode=状態異常 / grace=回復 / greed=ドロップ。戦闘側で使用。
      erodeMul: 1 + pb.erode,
      graceMul: 1 + pb.grace,
      greedMul: 1 + pb.greed,
      tier3: t3, // ★3条件効果フラグ {power,guard,vigor,...}
      tier4: passiveTier4(ind.passives), // ★4場効果フラグ
    };
  }

  // === acquired state =========================================================
  const DROP = { rate: 1.0, amount: 1 };
  const ORB_RATE = 0.004; // 〇〇の玉 ドロップ率 — 極低
  const shards = {}; // id -> shard count
  const released = {}; // id -> recruited at least once
  const seen = {}; // id -> encountered in battle (図鑑に載る条件)
  const individuals = []; // owned individuals
  const deployed = []; // deployed individual UIDs (max PARTY_MAX)
  // 編成切り替えのクールタイム: 戦闘中は切り替えるたびに少し待つ。これがないと、
  // 戦闘中に仲間を外して入れ直すだけで全回復して戻せてしまう (回復ハメ防止)。
  let battleActive = false; // 戦闘中だけ CT を適用 (game.js が随時セット)
  let lastSwitchAt = -Infinity; // 直近に編成を切り替えた時刻 (ms)
  const nowMs = () => Date.now();
  function switchCooldownMs() {
    if (!battleActive) return 0;
    const r = SWITCH_COOLDOWN_MS - (nowMs() - lastSwitchAt);
    return r > 0 ? r : 0;
  }
  for (const s of SPECIES) {
    shards[s.id] = 0;
    released[s.id] = false;
  }

  const listeners = [];
  const emit = () => listeners.forEach((fn) => fn());

  function markSeen(id) {
    if (!seen[id]) {
      seen[id] = true;
      emit();
    }
  }

  function needOf(id) {
    const s = speciesById(id);
    return s ? s.shardsNeeded : Infinity;
  }
  function recordDefeat(id) {
    if (!(id in shards)) return 0;
    if (Math.random() >= DROP.rate) return 0;
    shards[id] += DROP.amount;
    emit();
    return DROP.amount;
  }
  // デバッグ: 全種族に欠片を n 個ずつ付与し、図鑑に載るよう遭遇済みにもする。
  function debugGrantAllShards(n) {
    const amt = n == null ? 10 : n;
    for (const s of SPECIES) {
      shards[s.id] = (shards[s.id] || 0) + amt;
      seen[s.id] = true;
    }
    emit();
    return amt;
  }
  // 欠片を id に n 個加算 (オフライン精算等のまとめ付与用)。
  function addShards(id, n) {
    if (!(id in shards) || n <= 0) return 0;
    shards[id] += n;
    emit();
    return n;
  }
  // 同種を何体でも: 必要数たまるたびに解放できる
  function canRelease(id) {
    return (shards[id] || 0) >= needOf(id);
  }

  const indByUid = (uid) => individuals.find((i) => i.uid === uid) || null;
  function deployUid(uid) {
    if (deployed.indexOf(uid) < 0 && deployed.length < PARTY_MAX) deployed.push(uid);
  }
  function release(id) {
    if (!canRelease(id)) return null;
    shards[id] -= needOf(id);
    const ind = makeIndividual(id);
    individuals.push(ind);
    released[id] = true;
    deployUid(ind.uid);
    emit();
    return ind;
  }
  function grantOrb(id) {
    if (!(id in shards)) return null;
    const ind = makeIndividual(id);
    individuals.push(ind);
    released[id] = true;
    deployUid(ind.uid);
    emit();
    return ind;
  }
  function rollOrb() {
    return Math.random() < ORB_RATE;
  }
  function toggleDeploy(uid) {
    if (switchCooldownMs() > 0) return false; // クールタイム中は切り替え不可
    const k = deployed.indexOf(uid);
    if (k >= 0) deployed.splice(k, 1);
    else if (deployed.length < PARTY_MAX) deployed.push(uid);
    else return false; // party full
    lastSwitchAt = nowMs(); // 成功した切り替えだけ CT を開始
    emit();
    return true;
  }
  // deployed UIDs, ordered 若い順 (front of the line first)
  function partyUids() {
    return deployed.slice().sort((a, b) => {
      const A = indByUid(a), B = indByUid(b);
      return (A ? A.num : 0) - (B ? B.num : 0);
    });
  }
  function partySlot(uid) {
    const k = partyUids().indexOf(uid);
    return k >= 0 ? k + 1 : 0; // 1-based slot number (0 = not deployed)
  }

  const individualsOf = (id) => individuals.filter((i) => i.speciesId === id);
  const individualsSorted = () => individuals.slice().sort((a, b) => a.num - b.num);
  const RANK_ORDER = { 並: 1, 良: 2, 優: 3 };
  function bestRankOf(id) {
    let best = null;
    for (const i of individualsOf(id)) if (!best || RANK_ORDER[i.rank] > RANK_ORDER[best]) best = i.rank;
    return best;
  }

  // デバッグ: 登録済み species の設計書タグ (family/role/box/skillType) を一覧表示。
  // コンソールで window.Collection.dumpSpecies() を実行して確認できる。
  function dumpSpecies() {
    const rows = SPECIES.map((s) => ({
      id: s.id, name: s.name, family: s.family, role: s.role, box: s.box, skillType: s.skillType,
      tagged: !!(s.family || s.role || s.box || s.skillType),
    }));
    if (console.table) console.table(rows);
    else console.log(rows);
    const set = rows.filter((r) => r.tagged).length;
    console.log('species tags: 設定済み ' + set + ' / 全 ' + rows.length + ' (未設定 ' + (rows.length - set) + ')');
    // 範囲外 (enum 外) のタグを持つ species を報告
    const bad = [];
    for (const s of SPECIES) {
      for (const k of Object.keys(TAG_ENUMS)) {
        if (s[k] != null && TAG_ENUMS[k].indexOf(s[k]) < 0) bad.push(s.id + '.' + k + '="' + s[k] + '"');
      }
    }
    console.log(bad.length ? '範囲外タグ: ' + bad.join(', ') : 'タグ語彙チェック: 全て正規 (範囲外0)');
    return rows;
  }

  // === セーブ/ロード: プレイヤーが得た可変データのみ ============================
  // 種族マスター(固定)は保存しない。復元時は speciesId から引き直す。
  function dumpState() {
    return {
      individuals: individuals.map((i) => ({
        uid: i.uid, num: i.num, speciesId: i.speciesId,
        ivs: { hp: i.ivs.hp, atk: i.ivs.atk, def: i.ivs.def, spd: i.ivs.spd },
        rank: i.rank, level: i.level, xp: i.xp, skillStage: i.skillStage,
        passives: (i.passives || []).map((p) => p && ({ family: p.family, tier: p.tier, equipped: p.equipped !== false })),
        locked: !!i.locked,
      })),
      shards: Object.assign({}, shards),
      seen: Object.assign({}, seen),
      released: Object.assign({}, released),
      deployed: deployed.slice(),
      uidSeq, numSeq,
    };
  }
  function loadState(s) {
    if (!s) return;
    individuals.length = 0;
    for (const i of s.individuals || []) {
      individuals.push({
        uid: i.uid, num: i.num, speciesId: i.speciesId,
        ivs: Object.assign({ hp: 1, atk: 1, def: 1, spd: 1 }, i.ivs || {}),
        rank: i.rank || '並', level: i.level || 1, xp: i.xp || 0, skillStage: i.skillStage || 1,
        passives: normalizePassives(i.passives), // 旧4枠形式も pool 形式へ正規化して取り込む
        locked: !!i.locked,
      });
    }
    for (const k of Object.keys(shards)) delete shards[k];
    Object.assign(shards, s.shards || {});
    for (const k of Object.keys(seen)) delete seen[k];
    Object.assign(seen, s.seen || {});
    for (const k of Object.keys(released)) delete released[k];
    Object.assign(released, s.released || {});
    deployed.length = 0;
    for (const u of s.deployed || []) deployed.push(u);
    if (typeof s.uidSeq === 'number') uidSeq = s.uidSeq; // 連番を継続(以後のidが衝突しない)
    if (typeof s.numSeq === 'number') numSeq = s.numSeq;
    // 保存後に追加された新種族のキーを補完 (欠けていても落ちない)
    for (const sp of SPECIES) {
      if (!(sp.id in shards)) shards[sp.id] = 0;
      if (!(sp.id in released)) released[sp.id] = false;
    }
    emit();
  }

  global.Collection = {
    SPECIES,
    DROP,
    PARTY_MAX,
    FAMILIES, // family の正規18系統 (enum)
    ROLES,
    BOXES,
    SKILL_TYPES,
    speciesById,
    registerSpecies,
    dumpSpecies, // デバッグ: 設計書タグ一覧
    makeIndividual,
    statsOf,
    // パッシブ (STEP8-a/8-b)
    PASSIVE_DEFS, // 8系統の定義 (UI表示・加算値)
    PASSIVE_SLOTS, // 採用できる枠数 (=4)
    AFFINITY, // 系統親和マップ (箱→得意/床/箱外の比率。8-e)
    RARITY_GRANT, // レアリティ補正 (高段/付与数/個体値の上振れ)
    INHERIT, // 昇華の調整値 (素材数 / 段上限)
    passiveBonus, // パッシブ配列 → ステ加算/メカニクス係数の合算 (プレイヤー側でも使う)
    countEquipped, // 個体の採用中パッシブ数
    grantPassive, // 付与: プールに1個追加 (空き枠なら採用)
    setPassiveEquipped, // 取捨選択: 枠の採用/解除 (4枠まで)
    removePassive, // 取捨選択: プールから1個破棄
    // ロック / 継承昇華 (STEP8-b)
    isLocked,
    toggleLock,
    inheritInfo, // 対象個体の各パッシブの昇華可否 (UI用)
    inheritMaterialUids, // 指定ファミリーの継承素材候補 uid
    inheritMaterialList, // 継承素材候補(サムネ/名前/Lv つき)
    inheritUpgrade, // 昇華実行 (素材消費 → 段+1)
    passiveEffectAt, // 指定ファミリー・段の効果テキスト
    passiveTierLabel, // 段(数値) → 表示ラベル ★N
    passiveTier3, // 採用中の★3系統フラグ {power,guard,...} (戦闘側で条件効果判定)
    passiveTier4, // 採用中の★4系統フラグ (戦闘側で場効果判定)
    // 経験値・レベル
    expValueFor, // 敵idの付与経験値
    awardDeployedExp, // 編成中の全個体に経験値分配 → レベルup uid配列
    gainExp, // 個体へ経験値付与 → 上がったレベル数
    xpNeed, // level→level+1 の必要経験値 (UI用)
    recordDefeat,
    debugGrantAllShards, // デバッグ: 全仲間の欠片を一括付与
    rollOrb,
    grantOrb,
    needOf,
    shardsOf: (id) => shards[id] || 0,
    isReleased: (id) => !!released[id],
    markSeen,
    isSeen: (id) => !!seen[id],
    canRelease,
    addShards, // 欠片をまとめて加算 (オフライン精算)
    release,
    individuals,
    individualsOf,
    individualsSorted,
    individualCount: (id) => individualsOf(id).length,
    indByUid,
    bestRankOf,
    rarityOf: (id) => {
      const s = speciesById(id);
      return s ? s.rarity : 0;
    },
    // 編成 (individual-based)
    partyUids,
    partySlot,
    isDeployedUid: (uid) => deployed.indexOf(uid) >= 0,
    toggleDeploy,
    deployedCount: () => deployed.length,
    // 切り替えクールタイム
    switchCooldownMs, // 残りミリ秒 (0 = 切り替え可能)
    switchCooldownTotal: SWITCH_COOLDOWN_MS,
    setBattleActive: (v) => { battleActive = !!v; }, // game.js が戦闘状態を通知
    dumpState, // セーブ用: 可変データを書き出す
    loadState, // ロード用: 可変データを復元する
    onChange: (fn) => listeners.push(fn),
  };
})(window);
