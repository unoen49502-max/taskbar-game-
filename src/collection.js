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
  const PARTY_MAX = 4; // 編成枠 (must match game.js)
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
      element: 'neutral', // 属性(第2段)。未指定は neutral
      rarity: 2,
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
  const ELEMENTS = ['neutral', 'fire', 'ice', 'thunder', 'dark', 'holy']; // 属性(第2段)。VFX資産に揃える
  const TAG_ENUMS = { family: FAMILIES, role: ROLES, box: BOXES, skillType: SKILL_TYPES, element: ELEMENTS };

  // === 固有技(必殺技) 器 =====================================================
  // 通常攻撃(skillType)とは別枠の必殺技。発動機構は game.js の ult 機構を流用(ゲージ→溜め→cast)。
  // この段は器＝全 family 共通の仮効果1つ(前方AoE=従来 ult の cast 相当)。次段で family ごとに中身を作る。
  // def: kind=効果種別(game.js の castが分岐) / cdMul=固有技CT倍率(baseInterval×これ。長め=ここぞの一撃) /
  //      windup=溜め秒 / radius=AoE半径 / dmgMul=威力倍率(ステ連動) / aheadX=対象不在時に前方へ置く距離。
  const UNIQUE_PLACEHOLDER = { id: 'placeholder_aoe', kind: 'aoe', cdMul: 12, windup: 0.45, radius: 96, dmgMul: 4.0, aheadX: 72 };
  // family → 固有技。B系(挙動が個性)は当面 仮効果、A系(属性が個性)は属性連動技(下記)に差し替え済み。
  const FAMILY_SKILLS = {};
  FAMILIES.forEach((f) => { FAMILY_SKILLS[f] = UNIQUE_PLACEHOLDER; });
  // === 技-1: A系ファミリー(属性が個性) = 属性連動技 kind:'elemental' ==========================
  // element は個体依存(ELEMENT_DEFS から自動: fire=炎+burn / ice=氷+slow / holy=光+mres / 雷闇=貫通 / neutral=無)。
  // 範囲(radius/aheadX)・威力(dmgMul)・CT(cdMul)・溜め(windup)を family で差別化(仮値・控えめ=再配分原則)。
  // magic:true は威力を魔法ルート(magic vs magicRes)に強制(ブレス/ビーム)。未指定は個体の role/skillType 準拠。
  FAMILY_SKILLS.dragon  = { id: 'dragon_breath', kind: 'elemental', cdMul: 14, windup: 0.55, radius: 132, dmgMul: 3.2, aheadX: 100, magic: true }; // 前方広ブレス
  FAMILY_SKILLS.slime   = { id: 'slime_burst',   kind: 'elemental', cdMul: 10, windup: 0.35, radius: 80,  dmgMul: 2.6, aheadX: 40 };  // 周囲小爆発
  FAMILY_SKILLS.bird    = { id: 'bird_strike',   kind: 'elemental', cdMul: 9,  windup: 0.30, radius: 92,  dmgMul: 2.4, aheadX: 64 };  // 素早い範囲(メイ友=色ごとの属性)
  FAMILY_SKILLS.eye     = { id: 'eye_beam',      kind: 'elemental', cdMul: 12, windup: 0.50, radius: 60,  dmgMul: 3.8, aheadX: 130, magic: true }; // 単体寄り貫通ビーム(狭・遠)
  FAMILY_SKILLS.object  = { id: 'object_burst',  kind: 'elemental', cdMul: 11, windup: 0.40, radius: 102, dmgMul: 2.8, aheadX: 72 };  // 汎用範囲
  FAMILY_SKILLS.aquatic = { id: 'aquatic_area',  kind: 'elemental', cdMul: 12, windup: 0.45, radius: 112, dmgMul: 2.8, aheadX: 80 };  // 氷/闇範囲
  // === 技-2: B系ファミリー(挙動が個性・固定効果) = kind:'aoe'(castAoE)＋def params で差別化(仮値・控えめ) ==========
  // 攻撃/タンク系: beast=前方範囲+強KB+発動後無防備 / demon=闇範囲(貫通)+自傷 / undead=範囲+強burn / insect=小範囲低CT手数 / golem=範囲強KB+自己防御。
  FAMILY_SKILLS.beast  = { id: 'beast_charge',  kind: 'aoe', cdMul: 11, windup: 0.40, radius: 96,  dmgMul: 3.0, aheadX: 80, kb: 2.2, selfVuln: { dur: 1.2, mul: 1.4 } }; // 突進範囲+強KB、発動後わずか無防備
  FAMILY_SKILLS.demon  = { id: 'demon_blast',   kind: 'aoe', cdMul: 12, windup: 0.50, radius: 100, dmgMul: 3.4, aheadX: 40, forceElement: 'dark', selfHpFrac: 0.08 }; // 周囲闇範囲(dark貫通)+自傷8%
  FAMILY_SKILLS.undead = { id: 'undead_curse',  kind: 'aoe', cdMul: 12, windup: 0.55, radius: 100, dmgMul: 2.6, aheadX: 72, status: { key: 'burn', dur: 5, mag: 8 } }; // 範囲+強burn(長・高DoT)
  FAMILY_SKILLS.insect = { id: 'insect_flurry', kind: 'aoe', cdMul: 7,  windup: 0.20, radius: 66,  dmgMul: 1.6, aheadX: 52 }; // 小範囲・低CT・軽威力(手数型)
  FAMILY_SKILLS.golem  = { id: 'golem_guard',   kind: 'aoe', cdMul: 13, windup: 0.50, radius: 92,  dmgMul: 1.2, aheadX: 36, kb: 2.6, selfVuln: { dur: 3.0, mul: 0.5 } }; // 範囲強KB+自己防御(被ダメ半減)
  // 支援/制御系: angel=範囲回復 / crystal=味方defバフ / sweets=小回復 / ghost=敵slow / plant=拘束(強slow) / spore=毒(強DoT)。
  FAMILY_SKILLS.angel   = { id: 'angel_heal',   kind: 'heal',    cdMul: 12, windup: 0.40, radius: 130, healFrac: 0.18 }; // 範囲の味方回復(大)
  FAMILY_SKILLS.crystal = { id: 'crystal_ward', kind: 'buffDef', cdMul: 13, windup: 0.40, radius: 130, dur: 5, mul: 0.6 }; // 範囲の味方に一時defバフ(被ダメ0.6)
  FAMILY_SKILLS.sweets  = { id: 'sweets_treat', kind: 'heal',    cdMul: 10, windup: 0.30, radius: 110, healFrac: 0.09 }; // 小回復
  FAMILY_SKILLS.ghost   = { id: 'ghost_haunt',  kind: 'debuff',  cdMul: 10, windup: 0.35, radius: 100, aheadX: 64, slowDur: 3.5, slowMag: 0.45, dmgMul: 0.8 }; // 範囲slow+薄ダメ
  FAMILY_SKILLS.plant   = { id: 'plant_bind',   kind: 'field',   cdMul: 12, windup: 0.45, radius: 92,  aheadX: 64, dur: 4.5, slowMag: 0.35, burn: { key: 'burn', dur: 3, mag: 4 } }; // 拘束(強slow)+弱DoT
  FAMILY_SKILLS.spore   = { id: 'spore_cloud',  kind: 'field',   cdMul: 12, windup: 0.45, radius: 92,  aheadX: 64, dur: 4.5, slowMag: 0.60, burn: { key: 'burn', dur: 6, mag: 9 } }; // 毒(強DoT)+弱slow
  // 大技VFXの型: fx='combo'(連撃/多段バラージ)を手数・多段・群れ系にマーク。未指定は既定 'meteor'(単発大爆発)。
  // game.js spawnUniqueFx が ult_<element>_<fx> を再生。属性は個体依存なので fx は技(family)側で決める。
  ['slime', 'bird', 'insect', 'undead', 'object'].forEach((f) => {
    if (FAMILY_SKILLS[f]) FAMILY_SKILLS[f] = Object.assign({}, FAMILY_SKILLS[f], { fx: 'combo' });
  });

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
      element: spec.element || 'neutral', // 属性(第2段)。未指定は neutral。サブダメの倍率差に使用
      uniqueSkill: spec.uniqueSkill || FAMILY_SKILLS[spec.family] || null, // 固有技(必殺技)。種族個別(看板レア) > family既定 > なし
      rarity: spec.rarity || 1,
      shardsNeeded: spec.shardsNeeded || 10,
      // 特殊ボーナス敵フラグ (器のみ; 渡されなければ false/null)。挙動は後STEPで実装。
      isBonusEnemy: !!spec.isBonusEnemy, // 特殊ボーナス敵か
      bonusType: spec.bonusType || null, // 'loot' (格上装備) / 'exp' (経験値ボーナス)
      fleeing: !!spec.fleeing, // 一定時間で逃走する
      noDirectAttack: !!spec.noDirectAttack, // 直接攻撃せず後方に陣取る
      thumb: spec.thumb || '../assets/thumbs/' + spec.id + '.png',
      hue: spec.hue || 0, // 色違い(色相シフト角)。0=元色。メニューはCSS filter/戦闘はpostFXで反映
      desc: spec.desc || '',
    });
    if (!(spec.id in shards)) shards[spec.id] = 0;
    if (!(spec.id in released)) released[spec.id] = false;
  }
  for (const s of SPECIES) validateTags(s); // 初期 species (accmarl) も検証

  // === owned individuals ======================================================
  // 個体値: 基本 ±20% (下限 IV_FLOOR 〜 IV_FLOOR+IV_SPAN)。高レアほど下限/上限を底上げ。上限クランプ。
  const IV_FLOOR = 0.8; // 個体値の下限 (レア0段時)
  const IV_SPAN = 0.4; // 個体値の振れ幅 (下限からの上乗せ乱数範囲)
  // 個体ランクの閾値: 4種IV平均が great以上=優 / good以上=良 / それ未満=並。div=平均の除数(=IV数)。
  const RANK_THRESHOLD = { great: 1.1, good: 0.97, div: 4 };
  // RARITY_GRANT は後方で定義されるが、rollIv は実行時(makeIndividual)に呼ばれるので参照可。
  function rollIv(rarity) {
    const lift = (Math.max(1, rarity || 1) - 1) * RARITY_GRANT.ivPerRarity;
    return Math.min(RARITY_GRANT.ivCap, IV_FLOOR + lift + Math.random() * IV_SPAN);
  }
  function rankFromIvs(ivs) {
    const avg = (ivs.hp + ivs.atk + ivs.def + ivs.spd) / RANK_THRESHOLD.div;
    if (avg >= RANK_THRESHOLD.great) return '優';
    if (avg >= RANK_THRESHOLD.good) return '良';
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
      bonus: {}, // 合体(ステ上乗せ強化)で得た恒久ステ加算 (9-d)。statKeys のみ
      plus: 0, // 配合の位(プラス値)。同種配合で+1、ステにボーナス
      locked: false, // お気に入りロック (継承素材から保護)
    };
  }

  // === 経験値・レベル・成長 ====================================================
  // 仲間(個体)の成長曲線。※game.js の同名 LEVEL(プレイヤー/敵スケール)とは別物のためリネーム。
  const ALLY_GROWTH = {
    growthPerLevel: 0.214, // 線形成長(案B): levelMul = 1 + (lv-1)*this。Lv99で~22倍(base40→~880)/Lv50~11.5倍。仮値
    xpBase: 20, // Lv1→2 の必要経験値
    xpExp: 1.5, // 必要経験値の伸び (level^xpExp で増える)
  };
  const EXP = { base: 5, perRarity: 6 }; // 敵1体の付与経験値 = base + rarity*perRarity
  const LEVEL_CAP = 99; // レベル上限 (味方個体・プレイヤー共通)。※game.js 側も同値で参照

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
    power: { name: 'フルパワー', short: 'フ', statPct: { atk: [0.09, 0.18, 0.27, 0.36] }, // 攻撃力↑(素ステ%・★1..★4。★4で+36%)
      t3: { text: '連続ヒットでダメージUP(最大+60%)', perHit: 0.08, max: 0.6, window: 2.0 },
      t4: { text: '攻撃時、足元に衝撃波(周囲の敵を追撃)', radius: 40, dmgFrac: 0.5, cd: 0.8 } },
    guard: { name: 'てっぺき', short: 'て', statPct: { def: [0.09, 0.18, 0.27, 0.36] }, // 物理防御↑(素ステ%・★1..★4。★4で+36%)
      t3: { text: '被ダメ-15% ／ 防御の50%を攻撃に加算', cut: 0.15, convFrac: 0.5 },
      t4: { text: '周囲に防御フィールド(範囲内の味方の被ダメ-20%)', radius: 58, cut: 0.2 } },
    vigor: { name: 'タフ', short: 'タ', statPct: { hp: [0.09, 0.18, 0.27, 0.36] }, // 最大HP↑(素ステ%・★1..★4。★4で+36%)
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
    const t = Math.max(1, tier || 1);
    const parts = [];
    // 素ステ%(power/guard/vigor。★1..★4で増える)
    if (def.statPct) {
      const tp = Math.min(PASSIVE_MAX_TIER, t) - 1;
      for (const k in def.statPct) parts.push(PASSIVE_STAT_LABEL[k] + ' +' + Math.round(def.statPct[k][tp] * 100) + '%');
    }
    // 固定ステ(swift/crit)・special(★1/★2でクランプ)
    const ti = Math.min(STAT_TIER_CAP, t) - 1;
    if (def.stats) for (const k in def.stats) {
      parts.push(PASSIVE_STAT_LABEL[k] + ' +' + def.stats[k][ti] + (k === 'critRate' || k === 'critDmg' ? '%' : ''));
    }
    if (def.special) for (const k in def.special) {
      parts.push(PASSIVE_SPECIAL_LABEL[k] + ' +' + Math.round(def.special[k][ti] * 100) + '%');
    }
    // ★3/★4 の条件・場効果を追記 (素ステ%と併記。★4も%は増えるので早期returnしない)
    if (t >= 4 && def.t4) parts.push(def.t4.text);
    else if (t >= 3 && def.t3) parts.push(def.t3.text);
    return parts.join(' / ');
  }
  const PASSIVE_SLOTS = 4; // 採用できる枠数 (4 < 欲しい数: ここが取捨選択になる)
  const PASSIVE_MAX_TIER = 4; // パッシブの最大段(★4)。normalizePassives/rollGrantTier/INHERIT が共有 (枠数 PASSIVE_SLOTS とは別概念)
  const STAT_TIER_CAP = 2; // ステ効果として反映される段の上限(★1/★2)。★3以上は t3/t4 の条件効果扱い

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
  const INHERIT = { need: 2, maxTier: PASSIVE_MAX_TIER }; // 昇華: 同パッシブ個体を need 体消費で段+1 / 上限段(=★4)

  // === STEP 9-d: 個体合体 (ステ上乗せ強化 / 進化) ===============================
  // 主体1 + 素材最大3。条件を満たせば進化、満たさなければ恒久ステ上乗せ強化(自動判定)。
  // 効率率・上限・レベル閾値・高レア判定・必要素材数は全て変数管理(テストプレイで調整)。
  const MERGE = {
    maxMaterials: 3, // 一度に投入できる素材の最大数
    // --- 効率率: 素材の「レベル＋レアリティ」で決まる上乗せ率 (高Lv・高レアほど効率↑) ---
    // eff = effBase + (素材Lv-1)*effPerLevel + (素材レア-1)*effPerRarity を [effMin,effMax] でクランプ
    effBase: 0.08, effPerLevel: 0.004, effPerRarity: 0.05, effMin: 0.05, effMax: 0.5,
    // --- 上限(キャップ): 主体の素ステに対する割合。高レア主体ほど上限が高い ---
    // cap = 主体素ステ × (capBaseFrac + (主体レア-1)*capPerRarity)。上乗せはこの上限へ漸近。
    // 3要素揃え(装備+40〜55%アンカー): r1+45%/r2+50%/r3+55%/r4+60%/r5+65%。装備と同帯・レア差(+0.05/段)は残す
    // が r5+220%のような独走はしない(旧 base0.6/perRarity0.4)。
    capBaseFrac: 0.45, capPerRarity: 0.05,
    statKeys: ['hp', 'atk', 'def', 'magic', 'magicRes'], // 恒久上乗せ対象ステ
    // --- 進化条件 ---
    // 進化に必要な主体レベル = base + (主体レア-1)*perRarity (仮値・テストプレイで調整)。
    // 例: ★1→Lv3 / ★3(ワイバーン)→Lv7 / ★4→Lv9。低レベルでも進化を試せる値にしてある。
    evoLevelBase: 3, evoLevelPerRarity: 2,
    highRarityThreshold: 3, // 頂点分岐(dragon_new)の「高レア素材」とみなすレア下限(緩め仮設定)
  };
  // 進化ツリー: 進化元 speciesId → 進化先。1箇所集約・調整しやすく。
  //  - 単線 { to }     : 主体と同 family の素材を need 体 (need 省略時 = 主体レア clamp maxMaterials)
  //  - 分岐 { branches }: 投入素材の系統で進化先が決まる ({matFamily, matCount, highRarity, to})
  const EVO_TREE = {
    // dragon (単線 → 頂点で分岐)
    firelizard: { to: 'babydragon' },
    babydragon: { to: 'wyvern' },
    wyvern: { to: 'dragon_new' },
    dragon_new: { branches: [
      { matFamily: 'dragon', matCount: 3, highRarity: true, to: 'hydra' }, // 高レアdragon系3体 → ヒュドラ
      { matFamily: 'demon', matCount: 3, highRarity: true, to: 'yamidra' }, // 高レアdemon系3体 → ダークドラゴン
    ] },
    // demon
    koakuma: { to: 'demon' },
    akadevi: { to: 'demon' },
    demon: { to: 'archdemon' },
    archdemon: { to: 'demonlord' },
    // angel (聖)
    cherub: { to: 'archangel' },
    archangel: { to: 'seraphim' },
    // angel (堕)
    seraph_low: { to: 'shito' },
    shito: { to: 'datten' },
    // golem
    stonegolem: { to: 'claygolem' },
    claygolem: { to: 'rockgolem' },
    rockgolem: { to: 'diamondgolem' },
    diamondgolem: { to: 'titan' },
    metalgolem: { to: 'diamondgolem' },
    // aquatic
    fishman: { to: 'tentacle' },
    tentacle: { to: 'lich' },
    lich: { to: 'oldone' },
    // beast / undead: 孤立していたレア4種を単線進化の to に組み込む (素材=進化元と同 family)。
    // これで cerberus/sphinx/cyclops/vampire が EVO_TARGETS 入り → 欠片入手不可(進化専用)へ統合。
    // 進化元は r3・同 role の既存種 (from の重複なし)。必要数/レベル条件は MERGE から自動導出。
    anubis: { to: 'cerberus' },     // beast  physical r3→r4
    minotaur: { to: 'cyclops' },    // beast  physical r3→r4
    naga: { to: 'sphinx' },         // beast  magic    r3→r4
    necromancer: { to: 'vampire' }, // undead magic    r3→r4
    // crow_gold は EVO_TREE に足さない: BONUS_ENEMY(loot/逃走/非攻撃)の特殊枠として恒久的に
    // 進化対象外。レア4だが欠片入手可を維持する (進化専用ルールの唯一の明示例外)。
  };
  // 進化で「入手する側」の種族集合 (進化先)。レア4+ かつ これに含まれる種族は欠片入手不可
  // (進化専用)。孤立レア4+のうち残る例外は crow_gold のみ (BONUS_ENEMY特殊枠・欠片入手可を維持)。
  const EVO_TARGETS = new Set();
  for (const k in EVO_TREE) {
    const e = EVO_TREE[k];
    if (e.to) EVO_TARGETS.add(e.to);
    if (e.branches) for (const b of e.branches) EVO_TARGETS.add(b.to);
  }
  function isEvoTarget(id) { return EVO_TARGETS.has(id); }
  function evoLevelNeed(rarity) {
    return MERGE.evoLevelBase + (Math.max(1, rarity || 1) - 1) * MERGE.evoLevelPerRarity;
  }
  // 欠片・玉での入手可否。レア4以上 かつ 進化先 の種族は不可 (進化合体でのみ入手)。
  function canRecruitByDrop(id) {
    const s = speciesById(id);
    const r = s ? (s.rarity || 1) : 1;
    return !(r >= 4 && EVO_TARGETS.has(id));
  }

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
      pool.push({ family: p.family, tier: Math.max(1, Math.min(PASSIVE_MAX_TIER, p.tier || 1)), equipped: on }); // 段は最大★4まで保持
    }
    return pool;
  }
  function countEquipped(ind) {
    return ((ind && ind.passives) || []).reduce((n, p) => n + (p && p.equipped ? 1 : 0), 0);
  }

  // パッシブ集計。9種ステへの加算とメカニクス係数(生の合算)を返す。プール配列(equipped 判定)
  // でも、旧4枠配列(プレイヤー側 [null|{family,tier}]、equipped 無し=採用扱い)でも受け付ける。
  // パッシブ4枠の合算。flat=固定加算(swift/crit の速度・クリ / special メカ係数)、
  // pct=素ステ%(power/guard/vigor の atk/def/hp 底上げ。★1..★4で増える。固定値だと高Lvで死ぬため%化)。
  // statsOf 側で 素ステ×(1+pct) + flat + 合体bonus に積む。
  function passiveBonus(passives) {
    const flat = { hp: 0, atk: 0, def: 0, magic: 0, magicRes: 0, moveSpd: 0, atkSpd: 0, critRate: 0, critDmg: 0, erode: 0, grace: 0, greed: 0 };
    const pct = { hp: 0, atk: 0, def: 0, magic: 0, magicRes: 0 };
    if (!passives) return { flat, pct };
    for (const p of passives) {
      if (!p || !p.family) continue;
      if (p.equipped === false) continue; // 採用していないパッシブはステに乗らない
      const def = PASSIVE_DEFS[p.family];
      if (!def) continue;
      const ti = Math.max(1, Math.min(STAT_TIER_CAP, p.tier || 1)) - 1; // 固定ステ/special は ★1/★2 でクランプ(従来)
      if (def.stats) for (const k in def.stats) flat[k] += def.stats[k][ti] || 0;
      if (def.special) for (const k in def.special) flat[k] += def.special[k][ti] || 0;
      // 素ステ%(★1..★4。★3/★4も%が増える=STAT_TIER_CAPではクランプしない)
      if (def.statPct) {
        const tp = Math.max(1, Math.min(PASSIVE_MAX_TIER, p.tier || 1)) - 1; // 0..3 (★1..★4)
        for (const k in def.statPct) pct[k] += def.statPct[k][tp] || 0;
      }
    }
    return { flat, pct };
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
    const cap = specialist ? PASSIVE_MAX_TIER : RARITY_GRANT.offMaxTier;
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
    ind.passives.push({ family, tier: Math.max(1, Math.min(STAT_TIER_CAP, tier || 1)), equipped: countEquipped(ind) < PASSIVE_SLOTS });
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
  const STAT_BASE = { hp: 40, atk: 10, def: 6, magic: 9, magicRes: 6, moveSpd: 10, atkSpd: 10 }; // 対応表へ寄せ(仮値)。role係数(atk1.3/magic1.45)込みでLv99≒280になるよう逆算。hp/速度据え置き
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
  // 9stat がどの個体値(4種)を流用するか＋レベル成長の対象か、の対応表 (statsOf/baseStatsOf 共用)。
  //   magic←atk / magicRes←def / moveSpd・atkSpd←spd。moveSpd/atkSpd は level:false (レベル非依存)。
  const IV_MAP = {
    hp: { iv: 'hp', level: true }, atk: { iv: 'atk', level: true }, def: { iv: 'def', level: true },
    magic: { iv: 'atk', level: true }, magicRes: { iv: 'def', level: true },
    moveSpd: { iv: 'spd', level: false }, atkSpd: { iv: 'spd', level: false },
  };
  // レベルによる基礎ステータス倍率。線形(案B): Lv1=1.0 から一定ペース(growthPerLevel)で伸び続ける。
  // Lv99上限(LEVEL_CAP)で頭打ち。飽和なし=中盤フラットが消え、放置ゲーらしく延々伸びる。
  function levelMul(level) {
    const lv = Math.max(1, level);
    return 1 + (lv - 1) * ALLY_GROWTH.growthPerLevel;
  }
  // level → level+1 に必要な経験値
  function xpNeed(level) {
    return Math.round(ALLY_GROWTH.xpBase * Math.pow(Math.max(1, level), ALLY_GROWTH.xpExp));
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
    if ((ind.level || 1) >= LEVEL_CAP) { ind.xp = 0; return 0; } // Lv99上限: これ以上は上がらず余剰も貯めない
    ind.xp += amount;
    let gained = 0;
    while (ind.level < LEVEL_CAP && ind.xp >= xpNeed(ind.level)) {
      ind.xp -= xpNeed(ind.level);
      ind.level += 1;
      gained += 1;
    }
    if (ind.level >= LEVEL_CAP) ind.xp = 0; // 上限到達時は余剰経験値を捨ててバーを空に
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

  // 9種ステータスをロール別テンプレから算出。STAT_BASE(係数)× ROLE_TEMPLATE × レアリティ補正 ×
  // レベル成長 × 個体値。個体値は4種(hp/atk/def/spd)なので、magic は atk、magicRes は def、moveSpd/atkSpd
  // は spd の個体値を流用する(同種でも個体差が出る)。hp/atk/def/magic/magicRes はレベルで成長
  // (キャップ漸近)、moveSpd/atkSpd はレベル非依存(移動・攻撃頻度をレベルで破綻させない)。
  function statsOf(ind) {
    const sp = speciesById(ind.speciesId);
    const role = (sp && sp.role) || 'physical';
    const tpl = ROLE_TEMPLATE[role] || ROLE_TEMPLATE.physical;
    const rmul = 1 + (((sp && sp.rarity) || 1) - 1) * RARITY_STAT_MUL;
    const m = levelMul(ind.level || 1);
    const iv = ind.ivs;
    // IV_MAP から「流用する個体値」と「レベル成長対象か」を引いて算出 (計算順・丸めは従来通り)。
    const g = (key) => {
      const mp = IV_MAP[key];
      const ivv = iv[mp.iv];
      return Math.round(STAT_BASE[key] * tpl[key] * rmul * (mp.level ? m : 1) * (ivv == null ? 1 : ivv));
    };
    // パッシブ4枠の加算/係数を合算 (素ステ + パッシブ)。装備はメインのみなのでここでは乗せない。
    const pb = passiveBonus(ind.passives); // {flat, pct}
    const t3 = passiveTier3(ind.passives); // ★3条件効果のフラグ(戦闘側で使用)
    const bo = ind.bonus || {}; // 合体の恒久上乗せ (9-d。loadState で新capにクランプ済み)
    // 素ステ×(1+パッシブ%) + 固定パッシブ + 合体bonus。%も合体も素ステ基準で加算的に積む(task準拠)。
    const stat = (k) => Math.round(g(k) * (1 + (pb.pct[k] || 0))) + (pb.flat[k] || 0) + (bo[k] || 0);
    let atk = stat('atk'); // 物理攻撃力
    const def = stat('def'); // 物理防御力
    // てっぺき★3: 防御の一部を攻撃へ還元 (派生ステ。tooltip/戦闘で同じ値になるようここで合算)。
    if (t3.guard && PASSIVE_DEFS.guard.t3) atk += Math.round(def * PASSIVE_DEFS.guard.t3.convFrac);
    return {
      hp: stat('hp'),
      atk: atk,
      def: def,
      magic: stat('magic'), // 魔法攻撃力 (IV_MAP: atk個体値を流用)
      magicRes: stat('magicRes'), // 魔法耐性 (IV_MAP: def個体値を流用)
      moveSpd: g('moveSpd') + pb.flat.moveSpd, // 移動速度 (IV_MAP: spd個体値・レベル非依存)
      atkSpd: g('atkSpd') + pb.flat.atkSpd, // 攻撃頻度 (IV_MAP: spd個体値・レベル非依存)
      critRate: tpl.critRate + pb.flat.critRate, // クリティカル率(%)
      critDmg: tpl.critDmg + pb.flat.critDmg, // クリティカル倍率(%。150=1.5倍)
      // メカニクス係数 (1+合算)。erode=状態異常 / grace=回復 / greed=ドロップ。戦闘側で使用。
      erodeMul: 1 + pb.flat.erode,
      graceMul: 1 + pb.flat.grace,
      greedMul: 1 + pb.flat.greed,
      tier3: t3, // ★3条件効果フラグ {power,guard,vigor,...}
      tier4: passiveTier4(ind.passives), // ★4場効果フラグ
    };
  }

  // === STEP 9-d: 合体ロジック (ステ上乗せ強化 / 進化) ==========================
  // 素ステ(ロール別テンプレ由来。パッシブ/上乗せを含まない)。上限(キャップ)の基準に使う。
  function baseStatsOf(ind) {
    const sp = speciesById(ind.speciesId);
    const role = (sp && sp.role) || 'physical';
    const tpl = ROLE_TEMPLATE[role] || ROLE_TEMPLATE.physical;
    const rmul = 1 + (((sp && sp.rarity) || 1) - 1) * RARITY_STAT_MUL;
    const m = levelMul(ind.level || 1);
    const iv = ind.ivs || { hp: 1, atk: 1, def: 1, spd: 1 };
    // statsOf と同じ IV_MAP を参照 (magic←atk / magicRes←def)。ここは5statとも level 成長対象。
    const g = (key) => { const mp = IV_MAP[key]; return Math.round(STAT_BASE[key] * tpl[key] * rmul * (mp.level ? m : 1) * iv[mp.iv]); };
    return { hp: g('hp'), atk: g('atk'), def: g('def'), magic: g('magic'), magicRes: g('magicRes') };
  }
  // 素材1体の効率率 (Lv＋レアで決まる。雑魚=わずか / 育てた高レア=高効率)。
  function mergeEffOf(matInd) {
    const sp = speciesById(matInd.speciesId);
    const r = (sp && sp.rarity) || 1;
    const e = MERGE.effBase + (Math.max(1, matInd.level || 1) - 1) * MERGE.effPerLevel + (r - 1) * MERGE.effPerRarity;
    return Math.max(MERGE.effMin, Math.min(MERGE.effMax, e));
  }
  // 素材集合 → 各ステの生上乗せ量 (素材ステ×効率の合算。上限/漸近の前)。
  function mergeRawGain(materialInds) {
    const out = {};
    for (const k of MERGE.statKeys) out[k] = 0;
    for (const m of materialInds) {
      const ms = statsOf(m);
      const eff = mergeEffOf(m);
      for (const k of MERGE.statKeys) out[k] += (ms[k] || 0) * eff;
    }
    return out;
  }
  // 主体レアに応じた各ステの上乗せ上限 (素ステ×割合)。
  function mergeCap(subjectInd) {
    const base = baseStatsOf(subjectInd);
    const sp = speciesById(subjectInd.speciesId);
    const frac = MERGE.capBaseFrac + (((sp && sp.rarity) || 1) - 1) * MERGE.capPerRarity;
    const cap = {};
    for (const k of MERGE.statKeys) cap[k] = Math.round(base[k] * frac);
    return cap;
  }
  // 上乗せ delta (上限へ漸近: 残り余地 × rawGain/(rawGain+cap))。現在値は ind.bonus。
  function mergeApplyDelta(subjectInd, materialInds) {
    const raw = mergeRawGain(materialInds);
    const cap = mergeCap(subjectInd);
    const cur = subjectInd.bonus || {};
    const delta = {};
    for (const k of MERGE.statKeys) {
      const c = cur[k] || 0;
      const head = Math.max(0, cap[k] - c); // 残り余地
      const G = raw[k];
      delta[k] = cap[k] > 0 && G > 0 ? Math.round(head * (G / (G + cap[k]))) : 0;
    }
    return { delta, cap, raw, cur };
  }
  // 素材候補(主体以外・ロック外・編成外)の uid。誤消費を防ぐ保護は装備合成と同じ。
  function mergeEligibleUids(subjectUid) {
    return individuals
      .filter((i) => i.uid !== subjectUid && !i.locked && deployed.indexOf(i.uid) < 0)
      .map((i) => i.uid);
  }
  function mergeMaterialList(subjectUid) {
    return mergeEligibleUids(subjectUid).map((uid) => {
      const i = indByUid(uid);
      const sp = i && speciesById(i.speciesId);
      return {
        uid, num: i ? i.num : 0, level: i ? i.level : 1,
        rarity: sp ? sp.rarity || 1 : 1, family: sp ? sp.family : null,
        name: sp ? sp.name : uid, thumb: sp ? sp.thumb : '',
      };
    });
  }
  // 投入素材から進化可否を判定 (単線=同family need体＋Lv / 分岐=素材系統で進化先決定)。
  function mergeEvoPlan(subjectInd, materialInds) {
    const sp = speciesById(subjectInd.speciesId);
    if (!sp) return null;
    const entry = EVO_TREE[sp.id];
    if (!entry) return null;
    const rarity = sp.rarity || 1;
    const levelNeed = evoLevelNeed(rarity);
    const levelOk = (subjectInd.level || 1) >= levelNeed;
    if (entry.to) {
      const need = entry.need != null ? entry.need : Math.min(MERGE.maxMaterials, Math.max(1, rarity));
      const sameFam = materialInds.filter((m) => { const s = speciesById(m.speciesId); return s && s.family === sp.family; });
      return {
        kind: 'line', to: entry.to, family: sp.family, need, have: sameFam.length,
        levelNeed, levelOk, ok: levelOk && sameFam.length >= need,
      };
    }
    if (entry.branches) {
      const branches = entry.branches.map((b) => {
        const matCount = b.matCount != null ? b.matCount : Math.min(MERGE.maxMaterials, Math.max(1, rarity));
        const matching = materialInds.filter((m) => {
          const s = speciesById(m.speciesId);
          if (!s || s.family !== b.matFamily) return false;
          if (b.highRarity && (s.rarity || 1) < MERGE.highRarityThreshold) return false;
          return true;
        });
        return { to: b.to, matFamily: b.matFamily, matCount, highRarity: !!b.highRarity, have: matching.length, ok: levelOk && matching.length >= matCount };
      });
      const hit = branches.find((b) => b.ok);
      return { kind: 'branch', branches, levelNeed, levelOk, to: hit ? hit.to : null, ok: !!hit };
    }
    return null;
  }
  // 合体プレビュー: 投入の組み合わせで「進化」か「強化」かを事前判定して返す (UI用)。
  function mergePreview(subjectUid, materialUids) {
    const subj = indByUid(subjectUid);
    if (!subj) return { ok: false, reason: '主体がいません' };
    const eligible = new Set(mergeEligibleUids(subjectUid));
    const mats = (materialUids || []).filter((u) => eligible.has(u)).slice(0, MERGE.maxMaterials)
      .map((u) => indByUid(u)).filter(Boolean);
    const evo = mergeEvoPlan(subj, mats);
    const from = speciesById(subj.speciesId);
    if (evo && evo.ok) {
      return { ok: true, mode: 'evolve', evo, from, to: speciesById(evo.to), matCount: mats.length };
    }
    const ad = mergeApplyDelta(subj, mats);
    return { ok: true, mode: 'upgrade', evo, from, matCount: mats.length, delta: ad.delta, cap: ad.cap, cur: ad.cur };
  }
  // 合体実行: 進化 or 強化を自動判定 → 素材消費。進化はレベルリセット＋パッシブ/上乗せ引き継ぎ。
  function mergeExecute(subjectUid, materialUids) {
    const subj = indByUid(subjectUid);
    if (!subj) return { ok: false, reason: '主体がいません' };
    const eligible = new Set(mergeEligibleUids(subjectUid));
    const matUids = (materialUids || []).filter((u) => eligible.has(u)).slice(0, MERGE.maxMaterials);
    const mats = matUids.map((u) => indByUid(u)).filter(Boolean);
    if (!mats.length) return { ok: false, reason: '素材を選んでください' };
    const evo = mergeEvoPlan(subj, mats);
    let result;
    if (evo && evo.ok) {
      const fromId = subj.speciesId;
      subj.speciesId = evo.to; // 種族を進化先へ差し替え (見た目/family/role/box/skillType/素ステが上位種に)
      subj.level = 1; subj.xp = 0; // レベルのみリセット (上位種として再育成)
      subj.passives = normalizePassives(subj.passives); // 4枠超過なら採用を整理 (通常は変化なし)
      // bonus(上乗せ) と ivs はそのまま引き継ぐ
      // 進化先を「入手済み」として図鑑に反映 (進化専用種はこれが唯一の入手記録)。
      if (!(evo.to in shards)) shards[evo.to] = 0;
      seen[evo.to] = true;
      released[evo.to] = true;
      result = { ok: true, mode: 'evolve', fromId, toId: evo.to, consumed: mats.length };
    } else {
      const { delta } = mergeApplyDelta(subj, mats);
      if (!subj.bonus) subj.bonus = {};
      for (const k of MERGE.statKeys) subj.bonus[k] = (subj.bonus[k] || 0) + (delta[k] || 0);
      result = { ok: true, mode: 'upgrade', delta, consumed: mats.length };
    }
    for (const u of matUids) { // 素材を消費 (元に戻せない)
      const k = individuals.findIndex((i) => i.uid === u);
      if (k >= 0) individuals.splice(k, 1);
    }
    emit();
    return result;
  }

  // === 配合 (breeding) — DQMライク2親配合 =====================================
  // 2親→1子。優先順: ①特殊配合(種名指し) ②同種→+ランク ③適応(相性)→1位上げ ④適応外→同位ブレンド。
  // 「ランクが上がる配合(結果が親より上位=レア↑ or +値↑)」は両親ともLv10以上が必須。
  const BREED = {
    rankUpMinLevel: 10, // ランクUP配合の両親Lv下限
    plusFrac: 0.06,     // +1あたりの恒久ステ上乗せ率(素ステ比)
  };
  // 特殊配合(順不同): 頂点/王モンスターの確定レシピ。
  const BREED_SPECIAL = [
    { a: 'archangel', b: 'archdemon', to: 'datten' },   // 聖×魔=堕天
    { a: 'archangel', b: 'unicorn', to: 'seraphim' },   // 聖獣
    { a: 'dragon_new', b: 'archdemon', to: 'yamidra' }, // 竜×魔=闇竜
    { a: 'dragon_new', b: 'oldone', to: 'hydra' },      // 竜×水=氷竜
    { a: 'archdemon', b: 'darkknight', to: 'demonlord' },
    { a: 'diamondgolem', b: 'rockgolem', to: 'titan' },
    { a: 'lich', b: 'tentacle', to: 'oldone' },
    { a: 'necromancer', b: 'bat', to: 'vampire' },
    { a: 'minotaur', b: 'koakuma', to: 'cerberus' },
  ];
  // 相性クラスタ: 同クラスタを共有する異系統は「適応」=1位上げ可。slimeは触媒(任意に適応)。
  const BREED_CLUSTERS = {
    dragon: ['ryu'], beast: ['ryu', 'mori'], aquatic: ['ryu', 'mizu'],
    demon: ['yami'], undead: ['yami'], ghost: ['yami'], eye: ['yami'],
    angel: ['sei'], crystal: ['sei', 'chi'],
    golem: ['chi'], object: ['chi'],
    plant: ['mori', 'mizu'], spore: ['mori', 'mizu'], insect: ['mori'],
    sweets: ['amami'], slime: ['amami'], bird: ['sora'],
  };
  function familiesCompatible(fa, fb) {
    if (!fa || !fb) return false;
    if (fa === fb) return true;
    if (fa === 'slime' || fb === 'slime') return true; // 触媒
    const ca = BREED_CLUSTERS[fa] || [], cb = BREED_CLUSTERS[fb] || [];
    return ca.some((c) => cb.indexOf(c) >= 0);
  }
  // family の rarity 帯の species id を1つ選ぶ。exactが無ければ tier-up は上へ、通常は下へフォールバック。
  function pickFamilySpecies(family, rarity, opts) {
    const o = opts || {}; const ex = new Set(o.exclude || []);
    const at = (r) => SPECIES.filter((s) => s.family === family && (s.rarity || 1) === r && !ex.has(s.id));
    let c = at(rarity);
    if (!c.length && o.up) for (let r = rarity + 1; r <= 5 && !c.length; r++) c = at(r);
    if (!c.length && !o.up) for (let r = rarity - 1; r >= 1 && !c.length; r--) c = at(r);
    return c.length ? c[Math.floor(Math.random() * c.length)].id : null;
  }
  // 2親のパッシブを統合 (family重複は高tier優先)。
  function breedPassivePool(pa, pb) {
    const map = {};
    for (const p of (pa || []).concat(pb || [])) {
      if (!p || !p.family) continue;
      if (!map[p.family] || (p.tier || 1) > map[p.family].tier) map[p.family] = { family: p.family, tier: p.tier || 1, equipped: false };
    }
    return Object.keys(map).map((k) => map[k]);
  }
  // 配合の判定 (種族/種別/+値/ランクUP有無)。UIの breedPreview から使う。
  function breedPlan(A, B) {
    const spA = speciesById(A.speciesId), spB = speciesById(B.speciesId);
    if (!spA || !spB) return null;
    const rA = spA.rarity || 1, rB = spB.rarity || 1;
    const hiSp = rA >= rB ? spA : spB, hiR = Math.max(rA, rB);
    const spc = BREED_SPECIAL.find((r) => (r.a === spA.id && r.b === spB.id) || (r.a === spB.id && r.b === spA.id));
    if (spc && speciesById(spc.to)) return { kind: 'special', toId: spc.to, rankUp: true, plus: 0 };
    if (spA.id === spB.id) return { kind: 'plus', toId: spA.id, rankUp: true, plus: Math.max(A.plus || 0, B.plus || 0) + 1 };
    if (familiesCompatible(spA.family, spB.family)) {
      const childFam = spA.family === 'slime' ? spB.family : spB.family === 'slime' ? spA.family : hiSp.family;
      const targetR = Math.min(5, hiR + 1);
      let toId = null;
      if (spA.family === spB.family) { const e = EVO_TREE[hiSp.id]; if (e && e.to && speciesById(e.to)) toId = e.to; }
      if (!toId) toId = pickFamilySpecies(childFam, targetR, { up: true, exclude: [spA.id, spB.id] });
      if (toId && (speciesById(toId).rarity || 1) > hiR) return { kind: 'tierup', toId, rankUp: true, plus: 0 };
      // 上位が見つからない → 横ブレンドへ
    }
    const latId = pickFamilySpecies(hiSp.family, hiR, { exclude: [spA.id, spB.id] }) || hiSp.id;
    return { kind: 'lateral', toId: latId, rankUp: false, plus: 0 };
  }
  function breedEligible(uid) {
    const i = indByUid(uid);
    return !!i && !i.locked && deployed.indexOf(uid) < 0;
  }
  function breedPreview(uidA, uidB) {
    const A = indByUid(uidA), B = indByUid(uidB);
    if (!A || !B) return { ok: false, reason: '親を2体えらんでください' };
    if (A.uid === B.uid) return { ok: false, reason: 'べつべつの2体をえらんでください' };
    if (A.locked || B.locked) return { ok: false, reason: 'ロック中は配合できません' };
    if (deployed.indexOf(A.uid) >= 0 || deployed.indexOf(B.uid) >= 0) return { ok: false, reason: '編成中は配合できません' };
    const plan = breedPlan(A, B);
    const toSp = plan && speciesById(plan.toId);
    if (!toSp) return { ok: false, reason: '配合先がありません' };
    const lvOk = !plan.rankUp || ((A.level || 1) >= BREED.rankUpMinLevel && (B.level || 1) >= BREED.rankUpMinLevel);
    return {
      ok: true, kind: plan.kind, rankUp: plan.rankUp, plus: plan.plus || 0,
      from: [spA_(A), spA_(B)], to: toSp,
      levelNeed: BREED.rankUpMinLevel, levelOk: lvOk,
      allowed: lvOk, reason: lvOk ? '' : ('ランクUPは両親Lv' + BREED.rankUpMinLevel + '以上'),
    };
  }
  const spA_ = (ind) => speciesById(ind.speciesId);
  function makeChild(toId, A, B, plus) {
    const child = makeIndividual(toId);
    const iv = {};
    for (const k of ['hp', 'atk', 'def', 'spd']) iv[k] = Math.max((A.ivs && A.ivs[k]) || 0, (B.ivs && B.ivs[k]) || 0); // 個体値は両親の良い方
    child.ivs = iv; child.rank = rankFromIvs(iv);
    child.passives = normalizePassives(breedPassivePool(A.passives, B.passives)); // 両親のパッシブ統合
    const bonus = {};
    for (const k of MERGE.statKeys) bonus[k] = Math.max((A.bonus && A.bonus[k]) || 0, (B.bonus && B.bonus[k]) || 0); // 上乗せは良い方を継承
    child.plus = plus || 0;
    if (child.plus > 0) { const base = baseStatsOf(child); for (const k of MERGE.statKeys) bonus[k] = (bonus[k] || 0) + Math.round((base[k] || 0) * BREED.plusFrac * child.plus); }
    child.bonus = bonus; child.level = 1; child.xp = 0;
    return child;
  }
  // 配合実行: 2親を消費して子を生成。図鑑にも反映。
  function breedExecute(uidA, uidB) {
    const pv = breedPreview(uidA, uidB);
    if (!pv.ok || !pv.allowed) return { ok: false, reason: pv.reason || '配合できません' };
    const A = indByUid(uidA), B = indByUid(uidB);
    const child = makeChild(pv.to.id, A, B, pv.plus);
    for (const uid of [uidA, uidB]) { const k = individuals.findIndex((i) => i.uid === uid); if (k >= 0) individuals.splice(k, 1); }
    individuals.push(child);
    seen[child.speciesId] = true; released[child.speciesId] = true; if (!(child.speciesId in shards)) shards[child.speciesId] = 0;
    emit();
    return { ok: true, kind: pv.kind, toId: child.speciesId, plus: child.plus, uid: child.uid };
  }

  // === acquired state =========================================================
  const DROP = { rate: 1.0, amount: 1 }; // 欠片ドロップ率/量 (装備の Equipment.DROP とは別物)
  // 欠片ドロップ率はレア度が高いほど低い (高レアの仲間ほど集めにくい)。index=rarity。
  // 必要数(shardsNeeded)も高レアほど多いので、二重に「高レアは希少」となる。
  // 溜まり過ぎ防止で全体を約半分に抑制 (コモンの毎回確定を廃止)。逓減カーブの形は維持。
  const SHARD_RATE = [0.5, 0.5, 0.34, 0.23, 0.15, 0.10, 0.07];
  function shardDropRate(rarity) {
    const r = Math.max(1, rarity || 1);
    if (r < SHARD_RATE.length) return SHARD_RATE[r];
    // テーブル外(将来の超高レア)は緩やかに逓減
    return SHARD_RATE[SHARD_RATE.length - 1] * Math.pow(0.7, r - (SHARD_RATE.length - 1));
  }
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
    if (!canRecruitByDrop(id)) return 0; // レア4+進化専用種は欠片を落とさない (9-d)
    const sp = speciesById(id);
    if (Math.random() >= shardDropRate(sp ? sp.rarity : 1)) return 0; // レア度で落ちにくく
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
    if (!canRecruitByDrop(id)) return 0; // 進化専用種にはまとめ付与もしない (9-d)
    shards[id] += n;
    emit();
    return n;
  }
  // 同種を何体でも: 必要数たまるたびに解放できる
  function canRelease(id) {
    if (!canRecruitByDrop(id)) return false; // 進化専用種は欠片解放不可 (進化合体でのみ入手)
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
    if (!canRecruitByDrop(id)) return null; // 進化専用種は玉でも入手不可 (9-d)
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
        bonus: Object.assign({}, i.bonus || {}), // 合体の恒久上乗せ (9-d)
        plus: i.plus || 0, // 配合の位(プラス値)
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
        rank: i.rank || '並', level: Math.min(LEVEL_CAP, i.level || 1), xp: i.xp || 0, skillStage: i.skillStage || 1, // Lv99超の旧セーブは99へクランプ
        passives: normalizePassives(i.passives), // 旧4枠形式も pool 形式へ正規化して取り込む
        bonus: Object.assign({}, i.bonus || {}), // 合体の恒久上乗せ (9-d。旧セーブは空)
        plus: i.plus || 0, // 配合の位(旧セーブは0)
        locked: !!i.locked,
      });
    }
    // 合体capを引き下げた際、旧セーブで cap 超過の上乗せを持つ個体を新cap へクランプ(全個体が新balanceに揃う)。
    // species はモジュール読込時に登録済みなのでここで mergeCap を引ける。
    for (const ind of individuals) {
      if (!ind.bonus) continue;
      const cap = mergeCap(ind);
      for (const k of MERGE.statKeys) if (ind.bonus[k] != null) ind.bonus[k] = Math.min(ind.bonus[k], cap[k]);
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
    LEVEL_CAP, // レベル上限99 (game.js のプレイヤーLvキャップと共有)
    FAMILIES, // family の正規18系統 (enum)
    ROLES,
    BOXES,
    SKILL_TYPES,
    speciesById,
    registerSpecies,
    FAMILY_SKILLS, // 固有技: family→技定義 (器・仮効果)
    DEFAULT_UNIQUE: UNIQUE_PLACEHOLDER, // 主人公など family 無しユニットの既定固有技
    dumpSpecies, // デバッグ: 設計書タグ一覧
    makeIndividual,
    statsOf,
    // パッシブ (STEP8-a/8-b)
    PASSIVE_DEFS, // 8系統の定義 (UI表示・加算値)
    PASSIVE_SLOTS, // 採用できる枠数 (=4)
    AFFINITY, // 系統親和マップ (箱→得意/床/箱外の比率。8-e)
    RARITY_GRANT, // レアリティ補正 (高段/付与数/個体値の上振れ)
    INHERIT, // 昇華の調整値 (素材数 / 段上限)
    // 個体合体 (STEP9-d): ステ上乗せ強化 / 進化
    MERGE, // 合体の調整値 (効率率/上限/レベル閾値/高レア判定。全て変数管理)
    EVO_TREE, // 進化ツリー (進化元→進化先。1箇所集約)
    isEvoTarget, // 進化で入手する側の種族か (レア4+はこれだと欠片入手不可)
    canRecruitByDrop, // 欠片/玉で入手できるか (進化専用種は false)
    evoLevelNeed, // 進化に必要な主体レベル (レアリティ別)
    baseStatsOf, // 素ステ (パッシブ/上乗せ抜き。UI/上限基準)
    levelMul, // レベル飽和カーブ倍率 (プレイヤーも味方と同じカーブに乗せるため game.js が参照)
    mergeMaterialList, // 素材候補(主体以外・ロック外・編成外)の一覧 (UI)
    mergePreview, // 投入の組み合わせで 進化/強化 を事前判定 (UI)
    mergeExecute, // 合体実行 (進化 or 強化 ＋ 素材消費)
    // 配合 (DQMライク2親配合)
    BREED, // 配合の調整値 (rankUpMinLevel=10 / plusFrac)
    breedPreview, // 2親→子 の事前判定 (種族/種別/+値/Lv条件)
    breedExecute, // 配合実行 (2親消費 → 子生成)
    breedEligible, // 親に選べるか (非ロック・非編成)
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
