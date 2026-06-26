/* TBH - STEP 5: collection data layer (two distinct structures)
 *
 *  1) 種族マスター (species master) — one fixed definition per species. Holds the
 *     "full vessel" of fields for future 育成/編成/固有技/パッシブ even though most
 *     are not yet wired into combat.
 *  2) 入手個体 (owned individual) — one generated per release. Same species can be
 *     released multiple times -> multiple individuals with their own uid + IVs.
 *
 * Combat only consumes the basics this STEP (base stats / party / auto-attack /
 * rarity). Active skill ids, passive slots and IVs are stored but NOT activated;
 * later STEPs fill those in.
 */
(function (global) {
  // === 種族マスター: add a new creature by adding one row here ===============
  // role: wall/physical/ailment/tank/support/magic/allround
  // personality(箱・性格): heavy/assault/curse/bombard/decisive/support/allround
  // activeSkill(固有アクティブ技 アーキタイプ): orb/charge/flurry/ult/field
  const SPECIES = [
    {
      id: 'accmarl',
      name: 'アックマール',
      silhouette: 'slime', // ベースシルエット種別
      sprite: 'accmarl', // 使用スプライト参照 (SPRITES のキー)
      family: 'slime_family', // 系統タグ
      role: 'physical', // ロールタグ
      personality: 'assault', // 箱・性格 (パッシブ親和)
      rarity: 2, // レアリティ (1..5)
      base: { hp: 44, atk: 8, def: 3, spd: 10 }, // 基礎ステータスの素 (キャップ漸近前提)
      activeSkill: 'charge', // 固有アクティブ技ID (体当たり) ※今は値のみ・発動しない
      shardsNeeded: 10, // 仲間化に必要な欠片数
      thumb: '../assets/thumbs/accmarl.png',
      desc: '夜にうまれた小さな悪魔。カケラを集めると仲間になる。ぷにぷに。',
    },
    // { id: 'bat', name: 'バット', silhouette:'...', sprite:'...', ... },  // future row
  ];
  const speciesById = (id) => SPECIES.find((s) => s.id === id) || null;

  // === 入手個体 generation ====================================================
  // IV = 各ステータス独立の成長率係数 (±20%, 連続値)。今は保持のみ・戦闘へ厳密反映しない。
  function rollIv() {
    return 0.8 + Math.random() * 0.4; // 0.8 .. 1.2
  }
  // 全体ランク(優/良/並) は個体値から導出 (今は簡易: 平均で判定)
  function rankFromIvs(ivs) {
    const avg = (ivs.hp + ivs.atk + ivs.def + ivs.spd) / 4;
    if (avg >= 1.1) return '優';
    if (avg >= 0.97) return '良';
    return '並';
  }

  let uidSeq = 0;
  function makeIndividual(speciesId) {
    const ivs = { hp: rollIv(), atk: rollIv(), def: rollIv(), spd: rollIv() };
    return {
      uid: 'ind_' + ++uidSeq, // 一意な個体ID
      speciesId, // 参照する種族ID
      ivs, // 個体値 (各ステータス 0.8..1.2)
      rank: rankFromIvs(ivs), // 全体ランク 優/良/並 (個体値から導出)
      level: 1, // 現在レベル (今は1固定)
      skillStage: 1, // 固有技の昇華段階 1..4 (初期1, 今は発動しない)
      passives: [null, null, null, null], // パッシブ4枠 (各: {family, stage} を入れる器, 今は空)
      inParty: false, // 編成中フラグ (隊列に出ているか)
    };
  }

  // === acquired state =========================================================
  const DROP = { rate: 1.0, amount: 1 }; // 撃破→欠片 (high for now)
  const shards = {}; // species id -> owned shard count
  const released = {}; // species id -> has been released at least once
  const individuals = []; // 入手個体の配列 (同種を別IDで複数持てる)
  for (const s of SPECIES) {
    shards[s.id] = 0;
    released[s.id] = false;
  }

  const listeners = [];
  const emit = () => listeners.forEach((fn) => fn());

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
  function canRelease(id) {
    return (shards[id] || 0) >= needOf(id); // 複数対応: 充分な欠片があれば再解放も可
  }
  // 解放: 欠片を消費して入手個体を1体生成する (同種でも別IDで増える)
  function release(id) {
    if (!canRelease(id)) return null;
    shards[id] -= needOf(id);
    const ind = makeIndividual(id);
    individuals.push(ind);
    released[id] = true;
    emit();
    return ind;
  }

  const individualsOf = (id) => individuals.filter((i) => i.speciesId === id);
  const RANK_ORDER = { 並: 1, 良: 2, 優: 3 };
  function bestRankOf(id) {
    let best = null;
    for (const i of individualsOf(id)) if (!best || RANK_ORDER[i.rank] > RANK_ORDER[best]) best = i.rank;
    return best;
  }

  // 編成リスト: 解放済み個体を先頭から最大 max 体。inParty フラグを更新して返す。
  function partyList(max) {
    individuals.forEach((i) => (i.inParty = false));
    const party = individuals.slice(0, Math.max(0, max));
    party.forEach((i) => (i.inParty = true));
    return party;
  }

  global.Collection = {
    SPECIES,
    DROP,
    speciesById,
    makeIndividual,
    recordDefeat,
    needOf,
    shardsOf: (id) => shards[id] || 0,
    isReleased: (id) => !!released[id],
    canRelease,
    release,
    individuals,
    individualsOf,
    individualCount: (id) => individualsOf(id).length,
    bestRankOf,
    rarityOf: (id) => {
      const s = speciesById(id);
      return s ? s.rarity : 0;
    },
    partyList,
    onChange: (fn) => listeners.push(fn),
  };
})(window);
