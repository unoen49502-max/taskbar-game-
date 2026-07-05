/* TBH - セーブ/ロード (状態の永続化・自動保存)
 *
 *  進行状態を1つのオブジェクトにまとめ、メインプロセス経由でユーザーデータ領域へ JSON 保存する。
 *  - 復元: 起動時に同期ロード → Collection/Equipment を復元し、進行データを scene へ渡す。
 *  - 自動保存: 一定間隔(AUTOSAVE_MS) + 終了時(beforeunload, 同期)で取りこぼし防止。
 *  - 堅牢性: 壊れた/無いセーブは握りつぶして新規ゲーム扱い。保存IOも try-catch で保護。
 *  保存するのは「プレイヤーが得た可変データ」(入手個体/欠片/装備/進行/レベル)。種族マスターは
 *  固定なので保存しない(復元時に speciesId から引き直す)。次STEPのオフライン精算用に savedAt を記録。
 */
(function (global) {
  const SAVE_VERSION = 1; // データ構造のバージョン (将来の移行用)
  const AUTOSAVE_MS = 30000; // 自動保存間隔(ms)。変数管理
  let scene = null;
  let timer = null;
  let loaded; // 起動時に1回だけ読む (undefined=未取得)
  let suspended = false; // リセット時に true → 以降の保存を一切行わない(削除直後の再保存を防ぐ)

  // 生のセーブを取得しパース (壊れていたら null)。
  function rawLoad() {
    if (loaded !== undefined) return loaded;
    let json = null;
    try { json = global.tbh && global.tbh.loadGameSync ? global.tbh.loadGameSync() : null; } catch (e) { json = null; }
    if (!json) { loaded = null; return null; }
    try {
      const d = JSON.parse(json);
      loaded = d && typeof d === 'object' ? d : null;
    } catch (e) {
      console.warn('[Save] セーブが壊れているため無視して新規開始:', e);
      loaded = null;
    }
    return loaded;
  }

  // 起動時の復元: Collection/Equipment を復元し、進行データ(or null)を返す。
  function restoreState() {
    const d = rawLoad();
    if (!d) return null;
    try {
      if (d.collection && global.Collection && global.Collection.loadState) global.Collection.loadState(d.collection);
      if (d.equipment && global.Equipment && global.Equipment.loadState) global.Equipment.loadState(d.equipment);
    } catch (e) {
      console.warn('[Save] 復元に失敗したため新規扱い:', e);
      return null;
    }
    return d.progress || null;
  }

  // 現在の状態を1オブジェクトにまとめる (保存対象の一元管理)。
  function collect() {
    const data = { version: SAVE_VERSION, savedAt: Date.now() }; // savedAt=最後に保存した時刻(次STEPのオフライン精算用)
    if (global.Collection && global.Collection.dumpState) data.collection = global.Collection.dumpState();
    if (global.Equipment && global.Equipment.dumpState) data.equipment = global.Equipment.dumpState();
    if (scene && scene.dumpProgress) data.progress = scene.dumpProgress();
    return data;
  }

  // 保存。sync=true は終了時用(同期書き込み)、通常は非同期。
  function save(sync) {
    if (suspended) return; // リセット中は保存しない(削除後にreloadで消えるのを守る)
    try {
      const json = JSON.stringify(collect());
      if (sync) { if (global.tbh && global.tbh.saveGameSync) global.tbh.saveGameSync(json); }
      else if (global.tbh && global.tbh.saveGame) global.tbh.saveGame(json);
    } catch (e) {
      console.warn('[Save] 保存に失敗(無視して続行):', e); // 保存失敗でアプリは落とさない
    }
  }

  // 自動保存の開始 (scene 確定後に呼ぶ)。間隔保存 + 終了時保存を仕込む。
  function start(sc) {
    scene = sc;
    if (timer) return;
    timer = setInterval(() => save(false), AUTOSAVE_MS);
    global.addEventListener('beforeunload', () => save(true)); // ウィンドウ/アプリ終了時に同期保存
  }

  // 最後に保存した時刻 (オフライン経過時間の算出に使う)。セーブが無ければ null。
  function lastSavedAt() {
    const d = rawLoad();
    return d && typeof d.savedAt === 'number' ? d.savedAt : null;
  }

  // 保存を停止 (セーブデータリセット時)。自動保存タイマーを止め、以降の save() を無効化する。
  function suspend() {
    suspended = true;
    if (timer) { clearInterval(timer); timer = null; }
  }

  global.Save = { restoreState, collect, save, start, lastSavedAt, suspend, AUTOSAVE_MS, SAVE_VERSION };
})(window);
