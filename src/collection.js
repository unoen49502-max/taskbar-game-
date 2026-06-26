/* TBH - STEP 4: collection (欠片) data layer
 *
 * Species master table + per-species shard counts and release flags. Everything
 * is keyed by species id and driven by iterating SPECIES, so adding a 2nd, 3rd…
 * enemy is just one more row here — combat drop, inventory list and dex all
 * pick it up automatically. (Stats live with combat; this is collection only.)
 *
 * State is in-memory for now (save/load is a later STEP).
 */
(function (global) {
  // === master data — ADD NEW SPECIES HERE (one row each) ===
  const SPECIES = [
    {
      id: 'accmarl',
      name: 'アックマール',
      shardsNeeded: 10,
      thumb: '../assets/thumbs/accmarl.png',
      desc: '夜にうまれた小さな悪魔。カケラを集めると仲間になる。ぷにぷに。',
    },
    // { id: 'bat', name: 'バット', shardsNeeded: 15, thumb: '...', desc: '...' },  // example future row
  ];

  // Drop tuning — high for now so progress is easy to see; lower later.
  const DROP = {
    rate: 1.0, // chance (0..1) a defeat yields a shard
    amount: 1, // shards per successful drop
  };

  const shards = {}; // id -> owned count
  const released = {}; // id -> boolean (recruited)
  for (const s of SPECIES) {
    shards[s.id] = 0;
    released[s.id] = false;
  }

  const listeners = [];
  function emit() {
    for (const fn of listeners) fn();
  }

  function needOf(id) {
    const s = SPECIES.find((x) => x.id === id);
    return s ? s.shardsNeeded : Infinity;
  }

  // Called on a defeat of the given species. Rolls the drop and returns how
  // many shards were gained (0 or DROP.amount).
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

  // Consume the required shards and mark the species recruited.
  function release(id) {
    if (!canRelease(id)) return false;
    shards[id] -= needOf(id);
    released[id] = true;
    emit();
    return true;
  }

  global.Collection = {
    SPECIES,
    DROP,
    recordDefeat,
    needOf,
    shardsOf: (id) => shards[id] || 0,
    isReleased: (id) => !!released[id],
    canRelease,
    release,
    onChange: (fn) => listeners.push(fn),
  };
})(window);
