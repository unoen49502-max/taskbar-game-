/* TBH - STEP: collection data layer (every enemy is collectible)
 *
 *  - 種族マスター (species master): one row per species. accmarl is defined here;
 *    every combat enemy is registered from game.js via registerSpecies() so the
 *    whole roster is collectible with one source of truth for the sprites.
 *  - 入手個体 (owned individual): generated on recruit (IV/rank/level/passive slots).
 *  - 仲間/編成: recruited species can be deployed to the party (max PARTY_MAX).
 *  - ドロップ: defeating a foe drops a カケラ for that species; very rarely it drops
 *    a "〇〇の玉" that recruits the species in one shot (grantOrb).
 */
(function (global) {
  const PARTY_MAX = 3; // 編成枠 (must match game.js)

  // role: wall/physical/ailment/tank/support/magic/allround
  // personality: heavy/assault/curse/bombard/decisive/support/allround
  // activeSkill: orb/charge/flurry/ult/field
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

  // register a combat enemy as a collectible species (called from game.js)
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
  function makeIndividual(speciesId) {
    const ivs = { hp: rollIv(), atk: rollIv(), def: rollIv(), spd: rollIv() };
    return {
      uid: 'ind_' + ++uidSeq,
      speciesId,
      ivs,
      rank: rankFromIvs(ivs),
      level: 1,
      skillStage: 1,
      passives: [null, null, null, null],
    };
  }

  // === acquired state =========================================================
  const DROP = { rate: 1.0, amount: 1 }; // 撃破→カケラ
  const ORB_RATE = 0.004; // 〇〇の玉 (一発仲間化) のドロップ率 — 極低
  const shards = {}; // id -> owned shard count
  const released = {}; // id -> recruited at least once
  const individuals = []; // owned individuals
  const deployed = []; // species ids currently in the party (max PARTY_MAX, ordered)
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
    return !released[id] && (shards[id] || 0) >= needOf(id);
  }
  function deploy(id) {
    if (released[id] && deployed.indexOf(id) < 0 && deployed.length < PARTY_MAX) deployed.push(id);
  }
  // recruit by spending カケラ
  function release(id) {
    if (!canRelease(id)) return null;
    shards[id] -= needOf(id);
    const ind = makeIndividual(id);
    individuals.push(ind);
    released[id] = true;
    deploy(id);
    emit();
    return ind;
  }
  // recruit instantly via a dropped 〇〇の玉 (no カケラ cost)
  function grantOrb(id) {
    if (!(id in shards)) return null;
    const fresh = !released[id];
    const ind = makeIndividual(id);
    individuals.push(ind);
    released[id] = true;
    if (fresh) deploy(id);
    emit();
    return ind;
  }
  function rollOrb() {
    return Math.random() < ORB_RATE;
  }

  function toggleDeploy(id) {
    if (!released[id]) return false;
    const k = deployed.indexOf(id);
    if (k >= 0) deployed.splice(k, 1);
    else if (deployed.length < PARTY_MAX) deployed.push(id);
    else return false; // party full
    emit();
    return true;
  }

  const individualsOf = (id) => individuals.filter((i) => i.speciesId === id);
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
    recordDefeat,
    rollOrb,
    grantOrb,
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
    // 編成
    partySpecies: () => deployed.slice(),
    isDeployed: (id) => deployed.indexOf(id) >= 0,
    toggleDeploy,
    deployedCount: () => deployed.length,
    onChange: (fn) => listeners.push(fn),
  };
})(window);
