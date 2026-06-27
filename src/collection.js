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
  const PARTY_MAX = 3; // 編成枠 (must match game.js)
  const SWITCH_COOLDOWN_MS = 6000; // 編成の切り替えクールタイム (戦闘中のみ)

  const SPECIES = [
    {
      id: 'accmarl',
      name: '黒スライム',
      silhouette: 'slime',
      sprite: 'accmarl',
      family: 'slime_family',
      role: 'physical',
      personality: 'assault',
      rarity: 2,
      base: { hp: 44, atk: 8, def: 3, spd: 10 },
      activeSkill: 'charge',
      shardsNeeded: 10,
      thumb: '../assets/thumbs/accmarl.png',
      desc: '夜にうまれた小さなスライム。カケラを集めると仲間になる。ぷにぷに。',
    },
  ];
  const speciesById = (id) => SPECIES.find((s) => s.id === id) || null;

  function registerSpecies(spec) {
    if (!spec || !spec.id || speciesById(spec.id)) return;
    SPECIES.push({
      id: spec.id,
      name: spec.name || spec.id,
      silhouette: spec.silhouette || 'misc',
      sprite: spec.sprite || spec.id,
      family: spec.family || 'unknown',
      role: spec.role || 'allround',
      personality: spec.personality || 'allround',
      rarity: spec.rarity || 1,
      base: spec.base || { hp: 40, atk: 8, def: 3, spd: 10 },
      activeSkill: spec.activeSkill || 'charge',
      shardsNeeded: spec.shardsNeeded || 10,
      thumb: spec.thumb || '../assets/thumbs/' + spec.id + '.png',
      desc: spec.desc || '',
    });
    if (!(spec.id in shards)) shards[spec.id] = 0;
    if (!(spec.id in released)) released[spec.id] = false;
  }

  // === owned individuals ======================================================
  function rollIv() {
    return 0.8 + Math.random() * 0.4; // ±20%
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
    const ivs = { hp: rollIv(), atk: rollIv(), def: rollIv(), spd: rollIv() };
    return {
      uid: 'ind_' + ++uidSeq,
      num: ++numSeq, // 取得順の通し番号 (若い順表示に使う)
      speciesId,
      ivs,
      rank: rankFromIvs(ivs),
      level: 1,
      skillStage: 1,
      passives: [null, null, null, null],
    };
  }
  // IV を反映した現在ステータス (レベルは今は1固定; 育成は後STEP)
  function statsOf(ind) {
    const sp = speciesById(ind.speciesId);
    const b = (sp && sp.base) || { hp: 40, atk: 8, def: 3, spd: 10 };
    return {
      hp: Math.round(b.hp * ind.ivs.hp),
      atk: Math.round(b.atk * ind.ivs.atk),
      def: Math.round(b.def * ind.ivs.def),
      spd: Math.round(b.spd * ind.ivs.spd),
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

  global.Collection = {
    SPECIES,
    DROP,
    PARTY_MAX,
    speciesById,
    registerSpecies,
    makeIndividual,
    statsOf,
    recordDefeat,
    rollOrb,
    grantOrb,
    needOf,
    shardsOf: (id) => shards[id] || 0,
    isReleased: (id) => !!released[id],
    markSeen,
    isSeen: (id) => !!seen[id],
    canRelease,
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
    onChange: (fn) => listeners.push(fn),
  };
})(window);
