/* TBH - STEP 2.5-b: independent attacks, knockback physics, tempo advantage
 *
 * Built on the 2.5-a world-coordinate + camera foundation. Combat is now live:
 *  - each unit attacks on its OWN cooldown (no shared tick) while in range
 *  - a hit pushes the victim's actual WORLD X backward; the attacker steps a
 *    little forward to chase, and the 2.5-a approach logic re-closes the rest
 *  - a hit also EXTENDS the victim's next cooldown (hit-stun), so whoever lands
 *    more hits keeps delaying the other -> a tempo (手数) advantage snowballs
 *  - damage/HP/defeat with a defeated counter
 *
 * Defeat handling is deliberately simple for now: a fresh enemy respawns ahead
 * at the same spawn distance (advancing to chase the next foe is the next STEP).
 *
 * The battle is a horizontal line: only X matters, no Y/depth.
 */

const VIEW_W = 560;
const VIEW_H = 96;
const UNIT_Y = 78; // screen Y for the units' bodies (battle is 1-D, Y is cosmetic)
const UNIT_SIZE = 40;

// Draw order: characters sit in depth bands so the main character always overlaps
// the rest. Enemies < allies < player; within a band ties fall back to spawn
// order. Floating text / banners live at depth 40+ (above every character).
// boss(56) is intentionally above the player AND the top boss HP bar(50-52): the
// giant boss reads as the foreground and may overlap the bar (which is wider, so
// HP still shows past its sides).
const DEPTH = { enemy: 10, ally: 20, player: 30, boss: 56 };
const OUTLINE_DEPTH_OFFSET = -0.2; // a unit's silhouette sits just behind its sprite
const BAR_DEPTH_OFFSET = 0.6; // a unit's HP/cooldown bars sit just above its sprite

// ----------------------------------------------------------------------------
// Sprite sheets. Each character has one or more animations, EACH from its own
// sheet (a strip of frameW x frameH frames). The animation key is `key_name`
// and its texture is `key_name_tex`. Shared per-character values:
//   scale       display upscale
//   bottomPad   empty rows below the feet inside the frame (fixes "floating")
//   headHeight  visible feet->head height (places the HP/CD bars)
//   faceRight   source art faces +X; flipped when it must face -X
// Measured content: hagumay idle/run rows ~27-61 (bottomPad ~2, height ~35);
// accmarl rows 13-51 (bottomPad 12, height ~42).
const SPRITES = {
  hagumay: {
    key: 'hagumay',
    frameW: 64,
    frameH: 64,
    scale: 1.5,
    bottomPad: 2,
    headHeight: 35,
    faceRight: true,
    range: 60, // melee reach / standing distance (STEP6 range system)
    // thin dark outline, slightly faint (lower alpha) for subtle separation
    outline: { color: 0x100a16, thickness: 1, alpha: 0.5 },
    // combined sheet (640x64 = 10 frames): idle 0-3, run 4-9. walk/damage/down
    // are separate sheets. damage/down are one-shot (loop:false).
    anims: {
      idle: { file: '../assets/hagumay_full_fix.png', start: 0, end: 3, fps: 6 },
      run: { file: '../assets/hagumay_full_fix.png', start: 4, end: 9, fps: 10 },
      walk: { file: '../assets/hagumay_walk_fix.png', start: 0, end: 6, fps: 9 },
      damage: { file: '../assets/hagumay_damage_fix.png', start: 0, end: 4, fps: 16, loop: false },
      down: { file: '../assets/hagumay_down_fix.png', start: 0, end: 6, fps: 11, loop: false },
      // two attack motions (7 frames each); one is picked at random per swing and
      // its playback is time-stretched to the attack pace (see ATTACK_ANIM).
      attack: { file: '../assets/hagumay_attack_fix.png', start: 0, end: 6, fps: 14, loop: false },
      attack2: { file: '../assets/hagumay_attack2_fix.png', start: 0, end: 6, fps: 14, loop: false },
    },
  },
  accmarl: {
    key: 'accmarl',
    frameW: 64,
    frameH: 64,
    scale: 0.8, // a bit smaller monster
    bottomPad: 12,
    headHeight: 42,
    faceRight: true,
    range: 56,
    displayName: '黒スライム',
    anims: {
      idle: { file: '../assets/accmarl_small_idle.png', start: 0, end: 5, fps: 8 }, // no run
    },
  },
};

// ----------------------------------------------------------------------------
// Enemy roster (STEP 6). A big batch of biome-themed foes. Each sheet is 65x64
// frames; frame count + feet/head alignment were measured from the art. Built
// into SPRITES entries so preload/buildAnims/makeUnit treat them like any unit.
//   [id, 表示名, scale, range]   range = standing distance (bigger = stands further)
// frame meta: f=frames, bp=bottomPad(empty rows below feet), hh=headHeight
// ----------------------------------------------------------------------------
const ENEMY_ART = {
  lizard: { f: 13, bp: 12, hh: 44 }, turtle: { f: 13, bp: 8, hh: 50 }, bat: { f: 11, bp: 11, hh: 44 },
  cactus: { f: 11, bp: 7, hh: 51 }, beninoko: { f: 11, bp: 11, hh: 43 }, skeleton: { f: 13, bp: 9, hh: 47 },
  beetle: { f: 13, bp: 16, hh: 32 }, flyeye: { f: 13, bp: 14, hh: 39 }, piranha: { f: 13, bp: 9, hh: 45 },
  obake: { f: 13, bp: 10, hh: 44 }, bull: { f: 13, bp: 11, hh: 46 }, koakuma: { f: 13, bp: 14, hh: 37 },
  kogoblin: { f: 9, bp: 11, hh: 45 }, necromancer: { f: 11, bp: 3, hh: 58 }, crystalem: { f: 9, bp: 6, hh: 53 },
  darkknight: { f: 7, bp: 8, hh: 47 }, slimeg: { f: 13, bp: 9, hh: 45 }, slimec: { f: 13, bp: 10, hh: 43 },
  gearorb: { f: 13, bp: 7, hh: 51 }, boltorb: { f: 13, bp: 10, hh: 45 }, fireorb: { f: 13, bp: 9, hh: 46 },
  crow_black: { f: 13, bp: 5, hh: 55 }, crow_gold: { f: 13, bp: 6, hh: 53 }, crow_silver: { f: 13, bp: 5, hh: 55 },
  crow_purple: { f: 13, bp: 5, hh: 54 }, crow_blue: { f: 13, bp: 5, hh: 55 }, crow_red: { f: 9, bp: 5, hh: 55 },
  clapper: { f: 9, bp: 16, hh: 37 }, onair: { f: 7, bp: 20, hh: 27 }, mixmon: { f: 7, bp: 18, hh: 30 },
  gamepad: { f: 7, bp: 15, hh: 34 }, cammon: { f: 7, bp: 17, hh: 32 }, webcam: { f: 7, bp: 15, hh: 36 },
  headphone: { f: 7, bp: 11, hh: 45 }, micmon: { f: 7, bp: 13, hh: 43 }, stapler: { f: 7, bp: 18, hh: 30 },
  scissors: { f: 7, bp: 11, hh: 42 }, cutter: { f: 4, bp: 13, hh: 41 }, pen: { f: 5, bp: 10, hh: 46 },
  mug: { f: 7, bp: 16, hh: 40 }, panmon: { f: 5, bp: 12, hh: 44 }, akadevi: { f: 7, bp: 7, hh: 51 },
  spikeye: { f: 5, bp: 11, hh: 45 }, pmush: { f: 7, bp: 11, hh: 44 }, skelsword: { f: 7, bp: 12, hh: 41 },
  mimic: { f: 7, bp: 10, hh: 44 }, metalgolem: { f: 9, bp: 12, hh: 43 }, pghost: { f: 9, bp: 6, hh: 53 },
  yamidra: { f: 13, bp: 8, hh: 49 }, griffin: { f: 13, bp: 11, hh: 44 }, tenshi: { f: 12, bp: 8, hh: 50 },
  demon: { f: 12, bp: 11, hh: 44 }, tentacle: { f: 7, bp: 9, hh: 50 }, beholder: { f: 7, bp: 6, hh: 55 },
  manyeye: { f: 7, bp: 12, hh: 41 }, moth: { f: 7, bp: 9, hh: 47 }, fishman: { f: 7, bp: 9, hh: 47 },
  lich: { f: 11, bp: 3, hh: 60 }, phoenix: { f: 11, bp: 3, hh: 57 }, cerberus: { f: 11, bp: 7, hh: 51 },
  sphinx: { f: 11, bp: 8, hh: 49 }, hydra: { f: 13, bp: 3, hh: 57 }, unicorn: { f: 7, bp: 5, hh: 56 },
  harpy: { f: 7, bp: 2, hh: 59 }, minotaur: { f: 7, bp: 3, hh: 57 }, medusa: { f: 7, bp: 6, hh: 52 },
  naga: { f: 7, bp: 3, hh: 59 }, anubis: { f: 7, bp: 6, hh: 54 }, cyclops: { f: 13, bp: 6, hh: 53 },
  candydevil: { f: 9, bp: 8, hh: 49 }, donutmon: { f: 9, bp: 10, hh: 45 }, cupcake: { f: 9, bp: 4, hh: 56 },
  rockgolem: { f: 9, bp: 8, hh: 48 }, peromon: { f: 9, bp: 6, hh: 52 }, gumimon: { f: 9, bp: 4, hh: 55 },
  datten: { f: 13, bp: 4, hh: 56 }, ankoku: { f: 12, bp: 4, hh: 57 }, shito: { f: 13, bp: 6, hh: 58 },
  vampire: { f: 13, bp: 8, hh: 51 },
  // --- STEP 9: 新規15体 (番号88〜102。既存と同一 65x64 横ストリップ idle ループ) ---
  firelizard: { f: 9, bp: 12, hh: 37 }, babydragon: { f: 9, bp: 9, hh: 47 }, wyvern: { f: 9, bp: 11, hh: 43 },
  dragon_new: { f: 9, bp: 9, hh: 46 }, oldone: { f: 11, bp: 6, hh: 53 }, archdemon: { f: 11, bp: 8, hh: 48 },
  demonlord: { f: 11, bp: 6, hh: 47 }, cherub: { f: 9, bp: 14, hh: 38 }, seraph_low: { f: 9, bp: 8, hh: 48 },
  archangel: { f: 9, bp: 1, hh: 62 }, seraphim: { f: 13, bp: 0, hh: 63 }, stonegolem: { f: 9, bp: 5, hh: 52 },
  claygolem: { f: 9, bp: 3, hh: 56 }, diamondgolem: { f: 11, bp: 0, hh: 63 }, titan: { f: 13, bp: 1, hh: 62 },
};
const ENEMY_DEF = [
  ['lizard', 'リザード', 0.95, 58], ['turtle', 'カメソルジャー', 0.85, 56], ['bat', 'コウモリ', 0.8, 50],
  ['cactus', 'サボテンマン', 0.9, 64], ['beninoko', 'ベニノコ', 0.85, 50], ['skeleton', 'ガイコツ', 0.95, 58],
  ['beetle', 'コガネン', 0.8, 52], ['flyeye', 'とびめだま', 0.8, 52], ['piranha', 'パックンソウ', 0.85, 56],
  ['obake', 'おばけちゃん', 0.85, 56], ['bull', 'あばれうし', 1.05, 64], ['koakuma', 'こあくま', 0.95, 56],
  ['kogoblin', 'コゴブリン', 0.85, 56], ['necromancer', 'ネクロマンサー', 0.95, 70], ['crystalem', 'クリスタルゴーレム', 1.1, 72],
  ['darkknight', 'やみの騎士', 1.15, 70], ['slimeg', 'みどりスライム', 0.85, 50], ['slimec', 'クリスタルスライム', 0.85, 52],
  ['gearorb', '白スライム', 0.85, 56], ['boltorb', 'サンダースライム', 0.85, 56], ['fireorb', 'ほのおスライム', 0.85, 56],
  ['crow_black', 'メイ友', 0.85, 58], ['crow_gold', 'ゴールデンメイ友', 0.9, 60], ['crow_silver', 'シルバーメイ友', 0.9, 60],
  ['crow_purple', '紫メイ友', 0.9, 60], ['crow_blue', '青メイ友', 0.9, 60], ['crow_red', '赤メイ友', 0.9, 60],
  ['clapper', 'カチンコ', 0.8, 50], ['onair', 'オンエア', 0.8, 54], ['mixmon', 'サウンドミキサー', 0.85, 56],
  ['gamepad', 'コントローラ', 0.8, 52], ['cammon', 'のぞきカメラ', 0.85, 54], ['webcam', 'ウェブカメラ', 0.8, 50],
  ['headphone', 'ヘッドホン', 0.8, 52], ['micmon', 'ハウリンマイク', 0.8, 50], ['stapler', 'ホッチキス魔', 0.8, 52],
  ['scissors', 'ハサミ魔', 0.8, 50], ['cutter', 'カッター魔', 0.8, 50], ['pen', 'ペン魔', 0.8, 48],
  ['mug', 'のろいのマグ', 0.8, 50], ['panmon', '呪いのフライパン', 0.9, 52], ['akadevi', 'レッドデビル', 0.85, 58],
  ['spikeye', 'トゲめだま', 0.85, 56], ['pmush', 'どくキノコ', 0.85, 56], ['skelsword', 'ガイコツ剣士', 1.05, 60],
  ['mimic', 'ミミック', 0.95, 58], ['metalgolem', 'メタルゴーレム', 1.1, 72], ['pghost', 'むらさきゆうれい', 0.85, 56],
  ['yamidra', 'ダークドラゴン', 1.7, 84], ['griffin', 'グリフォン', 1.55, 74], ['tenshi', '守護天使', 1.25, 72],
  ['demon', 'デーモン', 1.5, 72], ['tentacle', 'しょくしゅかい', 1.1, 66], ['beholder', 'ひとつめだま', 0.9, 64],
  ['manyeye', 'マルチアイ', 0.9, 64], ['moth', 'ブレインイーター', 0.85, 60], ['fishman', 'ギョジン', 1.0, 60],
  ['lich', 'クトゥルー', 1.4, 72], ['phoenix', 'フェニックス', 1.1, 74], ['cerberus', 'ケルベロス', 1.15, 82],
  ['sphinx', 'スフィンクス', 1.2, 82], ['hydra', 'ヒュドラ', 1.5, 84], ['unicorn', 'やみユニコーン', 1.1, 74],
  ['harpy', 'ハーピー', 0.9, 64], ['minotaur', 'サテュロス', 0.95, 72], ['medusa', 'メデューサ', 0.9, 64],
  ['naga', 'ナーガ', 1.05, 72], ['anubis', 'アヌビス', 1.25, 72], ['cyclops', 'サイクロプス', 1.3, 80],
  ['candydevil', 'キャンディデビル', 0.85, 58], ['donutmon', 'ドーナツン', 0.8, 54], ['cupcake', 'カップケーキ魔', 0.8, 54],
  ['rockgolem', 'チョコゴーレム', 0.95, 74], ['peromon', 'ペロキャンディ', 0.8, 50], ['gumimon', 'グミベア', 1, 56],
  ['datten', '堕天使', 1.3, 74], ['ankoku', 'あんこく天使', 0.95, 74], ['shito', 'やみの使徒', 1.05, 74],
  ['vampire', 'ダークソーサラー', 1.1, 84],
  // --- STEP 9: 新規15体 (range は狙いレアに合わせて設定。レア5の3体は RARITY_OVERRIDE で手動) ---
  ['firelizard', '火吹きトカゲ', 0.95, 58], ['babydragon', 'ベビードラゴン', 0.9, 66], ['wyvern', 'ワイバーン', 1.35, 74],
  ['dragon_new', 'ドラゴン', 1.45, 82], ['oldone', '旧支配者', 1.5, 82], ['archdemon', 'アークデーモン', 1.4, 82],
  ['demonlord', '魔王', 1.55, 84], ['cherub', '見習い天使', 0.85, 58], ['seraph_low', '下級天使', 1.0, 66],
  ['archangel', '大天使', 1.35, 82], ['seraphim', '熾天使', 1.45, 84], ['stonegolem', '石ゴーレム', 1.1, 58],
  ['claygolem', 'クレイゴーレム', 1.1, 66], ['diamondgolem', 'ダイヤゴーレム', 1.3, 82], ['titan', 'タイタン', 1.65, 84],
];
// every unit gets a thin dark outline (like the main character) for separation,
// kept subtle (low alpha) so it reads as a line, not a halo. Light-bodied foes
// show it strongly, so they get an even fainter one.
const DEFAULT_OUTLINE = { color: 0x141018, thickness: 1, alpha: 0.35 };
const THIN_OUTLINE = { color: 0x141018, thickness: 1, alpha: 0.2 };
const THIN_OUTLINE_IDS = new Set(['skelsword', 'minotaur', 'griffin', 'cyclops', 'sphinx']);

// 設計書タグ (family / role / box / skillType) の確定値。登録時に該当 species へ
// 流し込むだけで、戦闘・ドロップ・表示の挙動には一切使わない (固有技の実装は後STEP)。
// 表に無い species は引き続き 4 つとも null。
const SPECIES_TAGS = {
  // --- 花畑 (バイオーム0) の10体 ---
  lizard: { family: 'beast', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  turtle: { family: 'beast', role: 'tank', box: 'heavy', skillType: 'field', element: 'neutral' },
  cactus: { family: 'plant', role: 'wall', box: 'heavy', skillType: 'charge', element: 'neutral' },
  beninoko: { family: 'spore', role: 'ailment', box: 'curse', skillType: 'field', element: 'dark' },
  beetle: { family: 'insect', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  kogoblin: { family: 'beast', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  piranha: { family: 'plant', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  bull: { family: 'beast', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  skeleton: { family: 'undead', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  pmush: { family: 'spore', role: 'ailment', box: 'curse', skillType: 'field', element: 'dark' },
  // --- キャンディの森 (バイオーム1) の6体 ---
  donutmon: { family: 'sweets', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  peromon: { family: 'sweets', role: 'ailment', box: 'curse', skillType: 'field', element: 'neutral' },
  candydevil: { family: 'sweets', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  cupcake: { family: 'sweets', role: 'magic', box: 'bombard', skillType: 'orb', element: 'neutral' },
  gumimon: { family: 'sweets', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  rockgolem: { family: 'golem', role: 'tank', box: 'heavy', skillType: 'ult', element: 'neutral' },
  // --- ビーチ (バイオーム2) の新規3体 (piranha/turtle は花畑で設定済み) ---
  fishman: { family: 'aquatic', role: 'physical', box: 'assault', skillType: 'flurry', element: 'ice' },
  bat: { family: 'beast', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  tentacle: { family: 'aquatic', role: 'ailment', box: 'curse', skillType: 'charge', element: 'ice' },
  // --- クリスタルの洞窟 (バイオーム3) の3体 ---
  crystalem: { family: 'crystal', role: 'tank', box: 'heavy', skillType: 'field', element: 'holy' },
  beholder: { family: 'eye', role: 'magic', box: 'bombard', skillType: 'orb', element: 'holy' },
  mimic: { family: 'object', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  // --- おもちゃの町 (バイオーム4) の新規3体 (beetle/mimic は別バイオームで設定済み) ---
  flyeye: { family: 'eye', role: 'magic', box: 'bombard', skillType: 'orb', element: 'fire' },
  spikeye: { family: 'eye', role: 'magic', box: 'bombard', skillType: 'orb', element: 'fire' },
  koakuma: { family: 'demon', role: 'magic', box: 'bombard', skillType: 'orb', element: 'dark' },
  // --- 星空のビーチ (バイオーム5) の新規5体 (flyeye は町で設定済み) ---
  obake: { family: 'ghost', role: 'physical', box: 'assault', skillType: 'flurry', element: 'ice' },
  pghost: { family: 'ghost', role: 'ailment', box: 'curse', skillType: 'field', element: 'ice' },
  manyeye: { family: 'eye', role: 'magic', box: 'bombard', skillType: 'orb', element: 'holy' },
  harpy: { family: 'beast', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  moth: { family: 'aquatic', role: 'ailment', box: 'curse', skillType: 'field', element: 'neutral' },
  // --- 砂漠 (バイオーム6) の新規7体 (cactus は花畑で設定済み) ---
  anubis: { family: 'beast', role: 'physical', box: 'decisive', skillType: 'charge', element: 'neutral' },
  sphinx: { family: 'beast', role: 'magic', box: 'bombard', skillType: 'orb', element: 'neutral' },
  naga: { family: 'beast', role: 'magic', box: 'bombard', skillType: 'orb', element: 'neutral' },
  medusa: { family: 'beast', role: 'ailment', box: 'curse', skillType: 'charge', element: 'neutral' },
  cyclops: { family: 'beast', role: 'physical', box: 'decisive', skillType: 'ult', element: 'neutral' },
  skelsword: { family: 'undead', role: 'physical', box: 'assault', skillType: 'flurry', element: 'dark' },
  minotaur: { family: 'beast', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  // --- 火山 (バイオーム7) の新規5体 (koakuma は町で設定済み) ---
  phoenix: { family: 'beast', role: 'magic', box: 'bombard', skillType: 'orb', element: 'fire' },
  akadevi: { family: 'demon', role: 'physical', box: 'assault', skillType: 'charge', element: 'ice' },
  demon: { family: 'demon', role: 'physical', box: 'decisive', skillType: 'ult', element: 'dark' },
  cerberus: { family: 'beast', role: 'physical', box: 'decisive', skillType: 'flurry', element: 'neutral' },
  hydra: { family: 'dragon', role: 'allround', box: 'allround', skillType: 'ult', element: 'ice',
    uniqueSkill: { id: 'hydra_multibreath', kind: 'multi_breath', magic: true, cdMul: 20, windup: 0.7, radius: 88, dmgMul: 3.0, offsets: [70, 145, 220], fx: 'combo' } }, // 看板: 多頭同時アイスブレス(3ゾーン)=連撃
  // --- 凍てついた聖域 (バイオーム8) の新規3体 (crystalem/harpy は設定済み) ---
  tenshi: { family: 'angel', role: 'support', box: 'support', skillType: 'field', element: 'holy' },
  griffin: { family: 'beast', role: 'physical', box: 'decisive', skillType: 'charge', element: 'neutral' },
  unicorn: { family: 'beast', role: 'magic', box: 'bombard', skillType: 'orb', element: 'neutral' },
  // --- デビルキャンディ工場 (バイオーム9) の新規2体 (他は別バイオームで設定済み) ---
  mug: { family: 'object', role: 'ailment', box: 'curse', skillType: 'field', element: 'neutral' },
  metalgolem: { family: 'golem', role: 'tank', box: 'heavy', skillType: 'ult', element: 'neutral' },
  // --- 堕ちた天国 (バイオーム10) の新規8体 (demon/skeleton は設定済み) ---
  datten: { family: 'angel', role: 'physical', box: 'decisive', skillType: 'ult', element: 'holy',
    uniqueSkill: { id: 'datten_judgment', kind: 'aoe', forceElement: 'holy', cdMul: 20, windup: 0.65, radius: 150, dmgMul: 4.0, aheadX: 90, selfHpFrac: 0.12, fx: 'combo' } }, // 看板: 範囲殲滅の光(holy=mres付与)+自傷12%(堕天の代償)=連撃(光の剣の雨)
  ankoku: { family: 'angel', role: 'magic', box: 'bombard', skillType: 'orb', element: 'dark' },
  shito: { family: 'angel', role: 'physical', box: 'assault', skillType: 'flurry', element: 'thunder' },
  vampire: { family: 'undead', role: 'magic', box: 'decisive', skillType: 'ult', element: 'dark' },
  yamidra: { family: 'dragon', role: 'allround', box: 'allround', skillType: 'ult', element: 'dark',
    uniqueSkill: { id: 'yamidra_voidbreath', kind: 'elemental', magic: true, cdMul: 22, windup: 0.8, radius: 220, dmgMul: 4.0, aheadX: 120 } }, // 看板: 全画面級の闇ブレス(dark貫通・超広範囲・長CT)
  lich: { family: 'aquatic', role: 'magic', box: 'decisive', skillType: 'ult', element: 'dark' },
  necromancer: { family: 'undead', role: 'magic', box: 'bombard', skillType: 'orb', element: 'dark' },
  darkknight: { family: 'undead', role: 'physical', box: 'heavy', skillType: 'charge', element: 'dark' },
  // --- レコーディングスタジオ (バイオーム11) の7体 ---
  micmon: { family: 'object', role: 'magic', box: 'bombard', skillType: 'orb', element: 'thunder' },
  mixmon: { family: 'object', role: 'support', box: 'support', skillType: 'field', element: 'thunder' },
  clapper: { family: 'object', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  onair: { family: 'object', role: 'magic', box: 'bombard', skillType: 'orb', element: 'thunder' },
  webcam: { family: 'object', role: 'magic', box: 'bombard', skillType: 'orb', element: 'thunder' },
  headphone: { family: 'object', role: 'physical', box: 'assault', skillType: 'flurry', element: 'thunder' },
  gamepad: { family: 'object', role: 'physical', box: 'assault', skillType: 'flurry', element: 'thunder' }, // スタジオ/自宅 両方に出るが species は1つ
  // --- 自宅 (バイオーム12) の新規6体 (gamepad/mug は別所で設定済み) ---
  cammon: { family: 'object', role: 'ailment', box: 'curse', skillType: 'field', element: 'thunder' },
  panmon: { family: 'object', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  stapler: { family: 'object', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  scissors: { family: 'object', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  cutter: { family: 'object', role: 'physical', box: 'assault', skillType: 'charge', element: 'neutral' },
  pen: { family: 'object', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  // --- ユニバーサル: スライム各色 (accmarl は collection.js 側で設定済み) ---
  slimeg: { family: 'slime', role: 'ailment', box: 'curse', skillType: 'charge', element: 'neutral' },
  slimec: { family: 'slime', role: 'wall', box: 'heavy', skillType: 'charge', element: 'ice' },
  gearorb: { family: 'slime', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  fireorb: { family: 'slime', role: 'physical', box: 'assault', skillType: 'charge', element: 'fire' },
  boltorb: { family: 'slime', role: 'magic', box: 'bombard', skillType: 'orb', element: 'thunder' },
  // --- ユニバーサル: メイ友 (カラス) 各色 ---
  crow_black: { family: 'bird', role: 'physical', box: 'assault', skillType: 'flurry', element: 'neutral' },
  crow_blue: { family: 'bird', role: 'ailment', box: 'curse', skillType: 'orb', element: 'ice' },
  crow_purple: { family: 'bird', role: 'magic', box: 'bombard', skillType: 'orb', element: 'thunder' },
  crow_red: { family: 'bird', role: 'physical', box: 'assault', skillType: 'flurry', element: 'fire' },
  crow_gold: { family: 'bird', role: 'support', box: 'support', skillType: 'field', element: 'neutral' },
  crow_silver: { family: 'bird', role: 'support', box: 'support', skillType: 'field', element: 'neutral' },
  // --- STEP 9: 新規15体 (dragon/aquatic/demon/angel/golem。既存 family に収まる) ---
  firelizard: { family: 'dragon', role: 'physical', box: 'assault', skillType: 'charge', element: 'fire' },
  babydragon: { family: 'dragon', role: 'magic', box: 'bombard', skillType: 'orb', element: 'fire' },
  wyvern: { family: 'dragon', role: 'physical', box: 'decisive', skillType: 'charge', element: 'fire' },
  dragon_new: { family: 'dragon', role: 'physical', box: 'decisive', skillType: 'ult', element: 'fire' }, // 既存 dragon/hydra/yamidra と別 id
  oldone: { family: 'aquatic', role: 'magic', box: 'decisive', skillType: 'ult', element: 'ice',
    uniqueSkill: { id: 'oldone_madness', kind: 'debuff', cdMul: 20, windup: 0.7, radius: 170, aheadX: 90, dmgMul: 1.0,
      statuses: [{ key: 'slow', dur: 5, mag: 0.4 }, { key: 'mres', dur: 5, mag: 0.5 }, { key: 'burn', dur: 5, mag: 6 }] } }, // 看板: 広範囲の狂気デバフ(slow+mres+burn 全盛り)
  archdemon: { family: 'demon', role: 'magic', box: 'decisive', skillType: 'ult', element: 'thunder' },
  demonlord: { family: 'demon', role: 'physical', box: 'decisive', skillType: 'ult', element: 'dark',
    uniqueSkill: { id: 'demonlord_ruin', kind: 'aoe', forceElement: 'dark', cdMul: 22, windup: 0.7, radius: 200, dmgMul: 4.2, aheadX: 80, selfVuln: { dur: 5, mul: 0.5 }, fx: 'combo' } }, // 看板: 超広範囲の闇爆発+自己強化(王の格)=連撃(虚無の連弾)
  cherub: { family: 'angel', role: 'support', box: 'support', skillType: 'field', element: 'holy' },
  seraph_low: { family: 'angel', role: 'physical', box: 'assault', skillType: 'charge', element: 'holy' },
  archangel: { family: 'angel', role: 'support', box: 'support', skillType: 'field', element: 'holy' },
  seraphim: { family: 'angel', role: 'support', box: 'support', skillType: 'field', element: 'holy',
    uniqueSkill: { id: 'seraphim_grace', kind: 'heal', cdMul: 22, windup: 0.6, allTargets: true, healFrac: 0.45, buffMul: 0.6, buffDur: 6 } }, // 看板: 全味方大回復+一時全能バフ(被ダメ減)
  stonegolem: { family: 'golem', role: 'tank', box: 'heavy', skillType: 'charge', element: 'neutral' },
  claygolem: { family: 'golem', role: 'wall', box: 'heavy', skillType: 'field', element: 'neutral' },
  diamondgolem: { family: 'golem', role: 'tank', box: 'heavy', skillType: 'ult', element: 'neutral' }, // 既存 crystalem(crystal) と区別 (family=golem)
  titan: { family: 'golem', role: 'tank', box: 'decisive', skillType: 'ult', element: 'neutral',
    uniqueSkill: { id: 'titan_fortress', kind: 'aoe', cdMul: 20, windup: 0.6, radius: 120, dmgMul: 1.5, aheadX: 40, kb: 3.0, selfVuln: { dur: 2.5, mul: 0.08 } } }, // 看板: 全体KB+自己ほぼ無敵(被ダメ8%・短時間)
};

// 特殊ボーナス敵のフラグ器 (金銀メイ友のみ)。器だけで、逃走/後方配置/格上ドロップ/
// 経験値ボーナスの実挙動は次STEP。registerSpecies がそのまま保持する。
const BONUS_ENEMY = {
  crow_gold: { isBonusEnemy: true, bonusType: 'loot', fleeing: true, noDirectAttack: true },
  crow_silver: { isBonusEnemy: true, bonusType: 'exp', fleeing: true, noDirectAttack: true },
};

// レアリティの手動上書き。基本は range からの自動算出だが、ここに id があれば
// その値を優先する (看板級などを個別に底上げ/調整するため)。base/shardsNeeded は
// rarity から算出されるので、上書きした rarity が自動的にそれらへ波及する。
const RARITY_OVERRIDE = {
  hydra: 5, // 看板レア: 自動算出は4だが手動で5に固定
  datten: 5, // 看板レア: 自動算出は3だが手動で5に固定
  yamidra: 5, // 看板レア: 自動算出は4だが手動で5に固定
  crow_gold: 4, // ゴールデンメイ友: ボーナスレア
  crow_silver: 3, // シルバーメイ友: ボーナスレア
  // STEP 9: レア5看板 (自動算出は range84→4 だが手動で5に固定。hydra/datten/yamidra と同じ仕組み)
  demonlord: 5, // 魔王
  seraphim: 5, // 熾天使
  titan: 5, // タイタン
  // ※ dragon_new/oldone/archdemon/archangel/diamondgolem は range82→自動で4 になるため上書き不要
};

// 攻撃モーションを持つ敵 (id -> 攻撃シートのフレーム数)。攻撃シートは idle と同じ
// 65x64 フレームの横ストリップ (assets/enemies/<id>_attack.png)。ここに載っている敵は
// 攻撃時にこのモーションを再生する (載っていなければ従来どおり idle のまま殴る)。
const ENEMY_ATTACK = {
  bull: 7, necromancer: 7, crystalem: 7, darkknight: 11, yamidra: 9, griffin: 11,
  tenshi: 9, demon: 7, lich: 9, phoenix: 9, hydra: 9, gumimon: 9,
  datten: 9, ankoku: 7, shito: 7, vampire: 11, cyclops: 9,
  // STEP 9: 新規15体のうち攻撃シートを持つ4体 (assets/enemies/<id>_attack.png, 9フレーム)
  oldone: 9, demonlord: 9, seraphim: 9, titan: 9,
};

// レア算出: range(立ち位置)からレアリティを導出。大きい敵=遠くに立つ=高レア。RARITY_OVERRIDE が優先。
function RARITY_FROM_RANGE(range) {
  return Phaser.Math.Clamp(Math.round((range - 50) / 8), 1, 5);
}
const SHARDS_BASE = 8; // 仲間化に必要なカケラの基礎数
const SHARDS_PER_RARITY = 2; // レア1段ごとの必要カケラ増分

for (const [id, name, scale, range] of ENEMY_DEF) {
  const a = ENEMY_ART[id];
  const anims = { idle: { file: '../assets/enemies/' + id + '.png', start: 0, end: a.f - 1, fps: 8 } };
  if (ENEMY_ATTACK[id]) {
    // one-shot swing, stretched to the attack pace at play time (updateUnitAnim)
    anims.attack = {
      file: '../assets/enemies/' + id + '_attack.png',
      start: 0, end: ENEMY_ATTACK[id] - 1, fps: 14, loop: false,
    };
  }
  SPRITES[id] = {
    key: id, frameW: 65, frameH: 64, scale, bottomPad: a.bp, headHeight: a.hh,
    faceRight: false, range, displayName: name, // this batch's art faces LEFT (-X)
    outline: THIN_OUTLINE_IDS.has(id) ? THIN_OUTLINE : DEFAULT_OUTLINE,
    anims,
  };
  // make every enemy collectible: register it as a species. rarity は range 由来
  // (大きい敵ほど高レア=収集価値が高い)。ただし戦闘ステは種族非依存で ENEMY_STATS 一律
  // (種族/レアによる敵ステ差は未実装。将来は enemyStatsForStage 側で倍率化=別TASK)。
  if (window.Collection && window.Collection.registerSpecies) {
    // 基本は range から自動算出、RARITY_OVERRIDE に指定があればそれを優先
    const rarity = RARITY_OVERRIDE[id] != null
      ? RARITY_OVERRIDE[id]
      : RARITY_FROM_RANGE(range);
    window.Collection.registerSpecies({
      id,
      name,
      sprite: id,
      rarity,
      shardsNeeded: SHARDS_BASE + rarity * SHARDS_PER_RARITY,
      thumb: '../assets/thumbs/' + id + '.png',
      ...(SPECIES_TAGS[id] || {}), // 設計書タグ (定義済みの species のみ; 他は null)
      ...(BONUS_ENEMY[id] || {}), // 特殊ボーナス敵フラグ (金銀メイ友のみ)
    });
  }
}

// per-biome THEMED foes (index = biome). Slimes + メイ友 are NOT listed here — they
// come from UNIVERSAL (every map) with AFFINITY weighting the biome's matching color.
const ENEMY_POOLS = [
  ['lizard', 'turtle', 'cactus', 'beninoko', 'beetle', 'kogoblin', 'piranha', 'bull', 'skeleton', 'pmush'], // 0 花畑
  ['donutmon', 'peromon', 'candydevil', 'cupcake', 'gumimon', 'rockgolem'], // 1 キャンディの森
  ['fishman', 'piranha', 'turtle', 'bat', 'tentacle'], // 2 ビーチ
  ['crystalem', 'beholder', 'mimic'], // 3 クリスタルの洞窟
  ['beetle', 'flyeye', 'spikeye', 'mimic', 'koakuma'], // 4 おもちゃの町
  ['obake', 'pghost', 'flyeye', 'manyeye', 'harpy', 'moth'], // 5 星空のビーチ
  ['anubis', 'sphinx', 'naga', 'medusa', 'cactus', 'cyclops', 'skelsword', 'minotaur'], // 6 砂漠
  ['phoenix', 'akadevi', 'koakuma', 'demon', 'cerberus', 'hydra', 'firelizard', 'babydragon', 'wyvern', 'dragon_new'], // 7 火山 (+ドラゴン系統4)
  ['tenshi', 'crystalem', 'griffin', 'harpy', 'unicorn', 'cherub', 'seraph_low', 'archangel', 'seraphim'], // 8 凍てついた聖域 (+天使系統4)
  ['candydevil', 'cupcake', 'gumimon', 'mug', 'koakuma', 'metalgolem', 'rockgolem', 'stonegolem', 'claygolem', 'diamondgolem', 'titan'], // 9 デビルキャンディ工場 (+ゴーレム系統4)
  ['datten', 'ankoku', 'shito', 'vampire', 'yamidra', 'lich', 'necromancer', 'demon', 'darkknight', 'skeleton', 'archdemon', 'demonlord', 'oldone'], // 10 堕ちた天国 (+悪魔系統2＋旧支配者)
  ['micmon', 'mixmon', 'clapper', 'onair', 'webcam', 'headphone', 'gamepad'], // 11 レコーディングスタジオ
  ['cammon', 'panmon', 'gamepad', 'stapler', 'scissors', 'cutter', 'pen', 'mug'], // 12 自宅
];
// スライム系統(黒/緑/クリスタル/白/ほのお/サンダー) ＋ メイ友(無印/青/紫/赤) は全マップに出現
const UNIVERSAL = ['accmarl', 'slimeg', 'slimec', 'gearorb', 'fireorb', 'boltorb', 'crow_black', 'crow_blue', 'crow_purple', 'crow_red'];
// 色違い(色相シフト)による数増し: 元スプライトを流用し hue だけ変えた別種族(独自の名前/系統/レア)。
// レアの穴埋め(配合の1段化)＋図鑑を厚く。通常入手(欠片/玉)も可=下でベースの出現プールに追加。
const RECOLORS = [
  { id: 'koakuma_g', base: 'koakuma', hue: 135, family: 'demon', rarity: 2, name: 'みどりあくま' },   // demon r2 穴埋め
  { id: 'akadevi_b', base: 'akadevi', hue: 205, family: 'demon', rarity: 2, name: 'あおデビル' },
  { id: 'slimeg_b', base: 'slimeg', hue: 100, family: 'slime', rarity: 2, name: 'あおスライム' },
  { id: 'slimeg_v', base: 'slimeg', hue: 165, family: 'slime', rarity: 2, name: 'むらさきスライム' },
  { id: 'babydragon_b', base: 'babydragon', hue: 105, family: 'dragon', rarity: 2, name: 'あおこりゅう' },
  { id: 'donutmon_p', base: 'donutmon', hue: 300, family: 'sweets', rarity: 2, name: 'ベリードーナツ' },
  { id: 'cactus_r', base: 'cactus', hue: 300, family: 'plant', rarity: 2, name: 'あかサボテン' },
  { id: 'beholder_v', base: 'beholder', hue: 265, family: 'eye', rarity: 3, name: 'まがんのめだま' },
  { id: 'harpy_g', base: 'harpy', hue: 130, family: 'beast', rarity: 3, name: 'みどりハーピー' },
  { id: 'cupcake_b', base: 'cupcake', hue: 210, family: 'sweets', rarity: 2, name: 'ミントカップケーキ' },
];
for (const rc of RECOLORS) {
  const b = SPRITES[rc.base];
  if (!b) continue;
  SPRITES[rc.id] = Object.assign({}, b, { displayName: rc.name, hue: rc.hue, recolorOf: rc.base }); // key=元(texture/anims共有)
  if (window.Collection && window.Collection.registerSpecies) {
    window.Collection.registerSpecies(Object.assign({}, SPECIES_TAGS[rc.base] || {}, {
      id: rc.id, name: rc.name, sprite: rc.base, rarity: rc.rarity, family: rc.family,
      shardsNeeded: SHARDS_BASE + rc.rarity * SHARDS_PER_RARITY,
      thumb: '../assets/thumbs/' + rc.base + '.png', hue: rc.hue, // 元サムネ＋メニュー側でhue-rotate
    }));
  }
  let placed = false; // 通常入手: ベースが居るプールへ (無ければ全マップ=UNIVERSAL)
  for (const pool of ENEMY_POOLS) if (pool.indexOf(rc.base) >= 0) { pool.push(rc.id); placed = true; break; }
  if (!placed) UNIVERSAL.push(rc.id);
}
// 各マップで出やすい(色が合う)ユニバーサル敵。出現時に重み付け加算される
const AFFINITY = [
  ['slimeg', 'crow_black'], // 0 花畑
  ['gearorb', 'crow_red'], // 1 キャンディの森
  ['slimec', 'crow_blue'], // 2 ビーチ
  ['slimec', 'gearorb', 'crow_blue'], // 3 クリスタルの洞窟
  ['boltorb', 'crow_blue'], // 4 おもちゃの町
  ['crow_purple', 'accmarl', 'slimec'], // 5 星空のビーチ
  ['gearorb', 'fireorb', 'crow_red'], // 6 砂漠
  ['fireorb', 'crow_red'], // 7 火山
  ['slimec', 'boltorb', 'crow_blue'], // 8 凍てついた聖域
  ['fireorb', 'crow_red'], // 9 デビルキャンディ工場
  ['accmarl', 'crow_purple'], // 10 堕ちた天国
  ['boltorb', 'crow_black'], // 11 レコーディングスタジオ
  ['boltorb', 'gearorb', 'crow_black'], // 12 自宅
];
const RARE_CROW = { gold: 0.006, silver: 0.015 }; // 金=0.6% / 銀=1.5% メイ友 (当たり敵。金がより希少。金銀別管理)
// 特殊ボーナス敵(金銀メイ友)の挙動パラメータ。通常敵と分岐させ isBonusEnemy で特殊ルートへ。
// 後方陣取り・非攻撃・逃走(討伐猶予)・経験値ボーナスを司る。猶予と倍率は金銀で別管理。
const BONUS = {
  rearOffset: 200, // プレイヤーからこの距離だけ前方(=敵側の奥)に陣取る。近接は届きにくく
                   // 遠隔(orb 射程240)や前進で詰めれば倒せる距離。届かなすぎるなら下げる。
  holdSpeed: 45, // 持ち場(rearOffset)へ寄る速度。低めにしてカイトを弱め、近接が詰め切りやすいように
  pinDist: 150, // 攻撃側がこの距離内まで詰めたら後退(hold)を止める(=ピン留め)。近接射程(~60)より広く
                // 取り、近接だけのパーティでも詰め切れば射程内に入れて倒せるように(遠隔orbは元々240で届く)
  flee: { gold: 9.0, silver: 9.0 }, // 出現から逃走開始までの猶予(秒)。近接だけの初期パーティでも詰め切れる
                                    // よう銀も金と同じに(以前は銀7sでザコ処理と重なり取り逃がしやすかった)。逃げ足の
                                    // 速さ(=メタルスライム感)は fleeSpeed が担うので、到達猶予は揃えてよい
  warn: 2.2, // 残りこの秒数を切ると逃走予兆(点滅)に入る
  blinkHz: 6, // 予兆点滅の速さ(Hz)
  fleeSpeed: 360, // 逃走開始後に画面外へ走り去る速度 (プレイヤーより速く逃げ切る)
  expMul: 25, // 銀(exp)撃破時の経験値倍率 (メタルスライム的レベリング)
};
const MEIYU_HOME_SCALE = 1.3; // メイ友は自宅マップでのみ通常の1.3倍

// --- hit reaction (被弾) — render-only; never touches combat coords/logic ---
// A short squash + recoil lean layered over the running idle/run loop, on top
// of the existing knockback and tint flash.
const HURT = {
  duration: 0.18, // seconds the reaction lasts
  squashX: 0.35, // horizontal stretch at the moment of impact (1 + this)
  squashY: 0.3, // vertical squash at impact (1 - this); accmarl プニッと潰れる
  lean: 6, // px of render-only recoil offset, in the knockback direction
};
const SPRITE_BASELINE_Y = 88; // screen Y where the sprites' feet rest (above ground)
const HIT_FX_SCALE = 0.8; // 汎用ヒット(打撃)エフェクトの表示倍率(48pxシート基準・実寸≈38px)。全近接キャラで使い回すため控えめ
const MAGIC_ORB_SCALE = 0.9; // 魔法弾(32px)の飛翔表示倍率
const MAGIC_NOVA_SCALE = 1.2; // 魔法着弾(32px)の表示倍率
const HIT_VARIANT_SCALE = 1.2; // 近接ヒット別種(32px)の表示倍率(≈38px)
// 近接ヒットのキャラ別割り当て(family→ヒット種)。攻撃の見た目をファミリーで振り分ける。
const HIT_BY_FAMILY = {
  beast: 'hit_slash', dragon: 'hit_slash', bird: 'hit_slash', insect: 'hit_slash', aquatic: 'hit_slash', // 爪・牙・翼=斬
  golem: 'hit_ring', object: 'hit_ring', crystal: 'hit_ring',                                            // 重い・硬い=衝撃
  slime: 'hit_flash', sweets: 'hit_flash', spore: 'hit_flash', plant: 'hit_flash',                       // 柔らかい=柔
  demon: 'hit_star', undead: 'hit_star', ghost: 'hit_star', eye: 'hit_star', angel: 'hit_star',          // 魔・異質=星
};
const HIT_DEFAULT = 'hit_star'; // 未定義ファミリーの近接ヒット
const PLAYER_HIT = 'hit_spark'; // 主人公(hagumay)の近接ヒット
const BAR_TOP_MARGIN = 5; // HP/CDバーがこれより上に行かないようにする上端 (大型キャラのはみ出し防止)
// やられた仲間の「ワイプ」(画面隅の小窓)演出。ダウン中は隊列から外れ、右上隅に灰色の小窓で並ぶ
// (左上はメニュー/ループのボタンがあるため右上に置く)。gap が負=右端から左へ並ぶ。
const WIPE = { x0: VIEW_W - 24, feetY: 42, gap: -36, scale: 0.42, boxW: 32, boxH: 40, tint: 0x8c8c8c };
const DAMAGE_ANIM_TIME = 0.32; // how long the damage animation holds before returning
// Player attack motion: pick one of two sheets at random and stretch its
// playback to the attack pace (a fraction of the cooldown interval), clamped so
// it stays snappy regardless of how fast/slow the current interval is.
const ATTACK_ANIM = { fraction: 0.62, minMs: 300, maxMs: 600 };

// soft elliptical shadow under each unit's feet (render-only)
const SHADOW = {
  color: 0x000000,
  alpha: 0.26,
  widthFactor: 0.62, // shadow width = UNIT_SIZE * scale * this
  heightRatio: 0.3, // flatness (height / width)
};

// ----------------------------------------------------------------------------
// Parallax background — meadow biome, 5 layers (256x128, seamless), back->front.
// `spd` is scroll speed relative to the camera (smaller = further away); values
// from the asset handoff doc. cropTop = which source row sits at the band's top
// (the art is 128 tall, the band 120, so we crop a little and keep the grass at
// the bottom). depth keeps every layer behind the units.
// ----------------------------------------------------------------------------
// --- stage / map progression ---
// 1周=45ステージ / 13背景(可変配分 MAP_STAGE_COUNTS)。stage45=Lv99到達(解禁カーブ stages45 と一致)。
// perMap は「ウェーブ難易度tier」(5ステージごとに+1tier)専用で、背景切替とは別軸(背景は可変配分で切替)。
const STAGE = { perMap: 5, total: 15, killsToClear: 5 }; // total は MAP_STAGE_COUNTS 合計(=45)で下記上書き。killsToClear は旧名残(実クリア=WAVE_PLAN)
// ウェーブ-2(道A・ホード): 1ステージ = 複数の雑魚波 → ボス。地域が深いほど 波数/敵数/密度/強さ が増す。
// stageWavePlan(stage) が地域深度(tier 0..7)から波構成を生成。値は仮(大確定でEXP/解禁カーブと詰める)。
const WAVE_CURVE = {
  maxTier: 7, // 地域深度 0..7 (8段階)
  wavesMin: 3, wavesMax: 6, // 波数 序盤3→終盤6
  zakoMin: 45, zakoMax: 110, // 1ステージ雑魚総数 序盤45→終盤110(~2分ぶん・仮)
  aliveMin: 8, aliveMax: 18, // 同時上限(密度=わちゃわちゃ)。序盤8→終盤18。負荷は60体でも一定なので余裕(実測)
  escalate: 0.6, // 波ごとの敵数の増分重み(小<中<大の緩急)
  waveHp: 0.2, waveAtk: 0.06, // 波内の強さ増(小波→大波)。atkは体数×atkで効くため控えめ
  tierHp: 0.15, tierAtk: 0.05, // 地域での強さ微増(主軸は数=ホード。atkは薄く)
};
// 最序盤救済(A): stage1-3 を特別に緩和(敵数/密度/atk/HP を抑制)。開始の最小パーティ(メイン+初期仲間crow_black)で
// 理不尽死しない導入に。stage4 で本来カーブ(=係数1.0)へなだらかに合流。全係数は仮値(通しプレイで微調整)。
const EARLY_STAGE_RELIEF = {
  untilStage: 3, // stage<=3 が緩和対象。stage4以降は無緩和(大確定のまま)
  atk:      { 1: 0.5,  2: 0.7,  3: 0.88 }, // 敵atk/magic(前衛が余裕でしのげる)
  hp:       { 1: 0.6,  2: 0.78, 3: 0.9 },  // 敵HP/def/magicRes(1-2体でも薙ぎ倒せる)
  count:    { 1: 0.55, 2: 0.72, 3: 0.88 }, // 1波の敵数(ホード密度を序盤は下げる)
  maxAlive: { 1: 0.5,  2: 0.7,  3: 0.85 }, // 同時出現上限(1-2体に全集中しない)
};
// stage と軸(atk/hp/count/maxAlive)から緩和係数を返す。stage4以降・未定義軸は 1.0(=無緩和,大確定不変)。
function stageRelief(stage, axis) {
  const s = Math.max(1, stage | 0);
  if (s > EARLY_STAGE_RELIEF.untilStage) return 1;
  const tbl = EARLY_STAGE_RELIEF[axis];
  return (tbl && tbl[s] != null) ? tbl[s] : 1;
}
// ステージ→波構成配列 [{count,hpScale,atkScale,maxAlive},...]。全波クリアで既存ボストリガー。
function stageWavePlan(stage) {
  const c = WAVE_CURVE;
  const tier = Math.max(0, Math.min(c.maxTier, Math.floor((Math.max(1, stage) - 1) / STAGE.perMap)));
  const f = c.maxTier ? tier / c.maxTier : 0; // 0(序盤)..1(終盤)
  const nWaves = Math.round(c.wavesMin + (c.wavesMax - c.wavesMin) * f);
  const total = Math.round(c.zakoMin + (c.zakoMax - c.zakoMin) * f);
  // stage1-3 は maxAlive/count を緩和係数で抑制(密度と敵数を下げる)。stage4+ は係数1.0で不変。
  const maxAlive = Math.max(1, Math.round((c.aliveMin + (c.aliveMax - c.aliveMin) * f) * stageRelief(stage, 'maxAlive')));
  const countRelief = stageRelief(stage, 'count');
  let wsum = 0; const weights = [];
  for (let i = 0; i < nWaves; i++) { const w = 1 + i * c.escalate; weights.push(w); wsum += w; } // 小<...<大
  const waves = [];
  for (let i = 0; i < nWaves; i++) {
    const p = nWaves > 1 ? i / (nWaves - 1) : 0; // ステージ内の波位置 0..1
    waves.push({
      count: Math.max(1, Math.round(total * weights[i] / wsum * countRelief)),
      hpScale: Math.round((1 + c.waveHp * p + c.tierHp * f) * 100) / 100,
      atkScale: Math.round((1 + c.waveAtk * p + c.tierAtk * f) * 100) / 100,
      maxAlive,
    });
  }
  return waves;
}

// 解禁カーブ(grind-gate想定Lv): ノーマル1周=45ステージで stage1→Lv1 / stage45→Lv99 を前傾指数で結ぶ。
// 各ステージの「敵と噛み合う想定Lv」の基準・進行の目安。exp小=前傾強(序盤サクサク)。^0.5=序盤テンポ・後半じっくり。
const UNLOCK_CURVE = { exp: 0.5, stages: 45, maxLv: 99 };
function unlockLvForStage(stage) {
  const c = UNLOCK_CURVE;
  const p = Math.max(0, Math.min(1, (Math.max(1, stage) - 1) / (c.stages - 1)));
  return Math.max(1, Math.round(1 + (c.maxLv - 1) * Math.pow(p, c.exp)));
}

// --- オフライン放置精算 (閉じてた時間ぶんの報酬。上限8時間) ---
// レートは「地域(biome)が後半ほど多い」簡易固定。全て変数管理(後で調整)。毎分あたり。
const OFFLINE = {
  capHours: 8, // 経過時間の上限(時間)
  minSeconds: 60, // これ未満の経過は精算しない(誤差)
  xpBase: 8, // 毎分の基礎経験値 (biome0)
  xpBiomeStep: 0.45, // 1地域進むごとに基礎の +45%
  shardBase: 0.5, // 毎分の基礎欠片
  shardBiomeStep: 0.4, // 1地域ごとに +40%
  equipPerHour: 0.6, // 1時間あたりの装備ドロップ数 (控えめ)
  equipMax: 4, // オフライン装備の上限個数
  defeatedPerMin: 2, // 撃破カウンタの加算(毎分)
};

// --- stage-clear sequence ---
const CLEAR = {
  bannerTime: 1.4, // seconds the "STAGE CLEAR!" celebration holds before exit
  exitSpeed: 380, // run speed (world u/s) while the party leaves the screen
  offMargin: 90, // px past the right edge before the transition fires
};

// --- tentative level system ---
// Defeating foes grants XP; leveling raises the player's HP/ATK. Enemies scale
// up per stage so leveling is needed to keep clearing. All placeholder numbers.
const LEVEL = {
  xpPerKill: 10,
  xpBase: 20, // XP needed for level 2...
  xpStep: 10, // ...+this each subsequent level
  // (旧) hpPerLevel/atkPerLevel の線形成長は廃止。プレイヤーは味方と同じ飽和カーブ(levelMul)へ統一。
  enemyHpPerStage: 0.18, // +18% enemy HP/DEF per stage (撃破感=味→敵ttk維持・据え置き)
  enemyAtkPerStage: 0.10, // 攻撃系のみの緩い伸び(ホードで前衛が溶けない=atk薄く。HPと別軸・仮値。旧0.18)
};
const LEVEL_CAP = 99; // プレイヤーのレベル上限。collection.js LEVEL_CAP(味方個体) と同値で運用

// Parallax maps. The sky layer is omitted (band top stays see-through). Each map
// is zoomed (scale) and cropped from cropTop (top of the far content) down to
// the ground at the bottom. `bands` are static solid colour fills in source-row
// space (used to stand in for the procedural sea/lava that the source animates).
// Layer vertical content (measured): meadow far58-79/mid69-88/near79-92/gnd79-127,
// volcano far5-75/gnd80-127, beach far51-60/gnd88-127/palm59-127.
// biome order is the playthrough order (set by the design). animated2 maps are
// self-contained procedural HTMLs run via the Maps2 sandbox (animated2 = factory
// name, ported into src/maps2/*.js); they draw their own 5 layers internally.
const MEADOW = {
  name: '花畑',
  scale: 1.4,
  cropTop: 40,
  bands: [],
  layers: [
    { key: 'meadow_far', file: '../assets/meadow/meadow-layer-far.png', spd: 0.18, depth: -40 },
    { key: 'meadow_mid', file: '../assets/meadow/meadow-layer-mid.png', spd: 0.4, depth: -30 },
    { key: 'meadow_near', file: '../assets/meadow/meadow-layer-near.png', spd: 0.62, depth: -20 },
    { key: 'meadow_gnd', file: '../assets/meadow/meadow-layer-gnd.png', spd: 0.75, depth: -10 },
  ],
};
const BEACH = {
  name: 'ビーチ',
  scale: 1.25,
  cropTop: 44,
  animated: 'beach', // live ocean + shore + gulls (ported from beach-bg-v4)
  layers: [
    { key: 'beach_far', file: '../assets/beach/beach-layer-far.png', role: 'far' },
    { key: 'beach_gnd', file: '../assets/beach/beach-layer-gnd.png', role: 'gnd' },
    { key: 'beach_palm', file: '../assets/beach/beach-layer-palm.png', role: 'palm' },
  ],
};
const VOLCANO = {
  name: '火山',
  scale: 1.25,
  cropTop: 35,
  animated: 'volcano', // live lava lake + embers (ported from volcano-bg-v8)
  layers: [
    { key: 'volcano_far', file: '../assets/volcano/volcano-layer-far.png', role: 'far' },
    { key: 'volcano_gnd', file: '../assets/volcano/volcano-layer-gnd.png', role: 'gnd' },
  ],
};
const M2 = (name, key) => ({ name, scale: 1.25, cropTop: 50, animated2: key });
const MAPS = [
  MEADOW,
  M2('キャンディの森', 'candyForest'),
  BEACH,
  M2('クリスタルの洞窟', 'crystalCave'),
  M2('おもちゃの町', 'toyTown'),
  M2('星空のビーチ', 'starryBeach'),
  M2('砂漠', 'desert'),
  VOLCANO,
  M2('凍てついた聖域', 'frozenHeaven'),
  M2('デビルキャンディ工場', 'devilCandyFactory'),
  M2('堕ちた天国', 'darkHeaven'),
  M2('レコーディングスタジオ', 'recordingStudio'),
  M2('自宅', 'streamerRoom'),
];
// 背景ごとのステージ数(可変配分)。前7背景×3 + 後6背景×4 = 45 = 1周。※どの背景を4にするかは仮(背景↔敵の紐づけ最適化は別途)。
const MAP_STAGE_COUNTS = [3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4]; // 13背景(=MAPS.length)、合計45
STAGE.total = MAP_STAGE_COUNTS.reduce((a, c) => a + c, 0); // 1周のステージ数(=45)。旧: MAPS.length*perMap=65(stage46-65が間延び)
// stage(1..total) → どの背景(mapIndex)か。可変配分の累積で引く(旧: 固定 floor((stage-1)/5))。
function mapIndexForStage(stage) {
  const s = (Math.max(1, stage) - 1) % STAGE.total; // 0-based (0..total-1)
  let acc = 0;
  for (let i = 0; i < MAP_STAGE_COUNTS.length; i++) { acc += MAP_STAGE_COUNTS[i]; if (s < acc) return i; }
  return MAP_STAGE_COUNTS.length - 1;
}
// 難易度ループ(段階2): 1周(45)クリアで難易度++ (ノーマル→ハード→ヘル)。敵HP/atkに倍率を掛け、装備も
// 敵実ステ連動で自動追従。味方Lvは1周で上限=難易度では上げない(装備/パッシブ/合体で挑むエンドコンテンツ)。
const DIFFICULTY_MUL = [1.0, 2.0, 4.0]; // 敵HP/atk 倍率(仮値・体感調整前提)。配列長=難易度段数(将来増やせる)
const DIFFICULTY_NAMES = ['ノーマル', 'ハード', 'ヘル'];

// ----------------------------------------------------------------------------
// Tunables (all gathered here for easy adjustment later)
// ----------------------------------------------------------------------------

// --- movement / engagement (world units; *_SPEED is world units per second) ---
// Two distinct speeds: ADVANCE_SPEED is the exploration run between fights;
// PLAYER_SPEED/ENEMY_SPEED are the slower in-combat closing (the "詰め").
const MOVE = {
  PLAYER_START_X: 0, // player's starting world X
  NEXT_ENEMY_DISTANCE: 520, // how far ahead (+X) the next foe spawns
  ADVANCE_SPEED: 340, // player run speed while advancing to the next foe
  PLAYER_SPEED: 220, // in-combat closing speed (re-closing after knockback)
  ENEMY_SPEED: 70, // enemy in-combat closing speed (側ごとの基準。個体で倍率がかかる)
  ATTACK_RANGE: 64, // attack/stop when the gap between centers reaches this
  accel: 2200, // 接近の加速度(px/s^2)。急発進は避けつつ素早く最高速へ(詰め直しが遅すぎない)
  startFrac: 0.45, // 詰め直しの初速 = 最高速 × これ (0から這わず、最初からそれなりに動く)
};

// 移動の個体差: 種族タグ(family/box/role)から「重さ」を推定し、移動速度とノックバック
// 受け量に倍率をかける。重い(golem/tank/heavy)=遅い・吹っ飛びにくい / 軽い(slime/bird等)=
// 速い・吹っ飛びやすい。値は仮(調整可)。同種でも個体値/ジッターでさらに散らす。
// speedMul=移動速度倍率, kbMul=被ノックバック倍率(受け), kbPower=与ノックバック倍率(攻め)。
// 重い=遅い・吹っ飛びにくい・よく飛ばす / 軽い=速い・吹っ飛びやすい・飛ばす力は弱い。
const MOVE_PROFILE = {
  heavy: { speedMul: 0.78, kbMul: 0.5, kbPower: 1.35 },
  mid: { speedMul: 1.0, kbMul: 1.0, kbPower: 1.0 },
  light: { speedMul: 1.25, kbMul: 1.35, kbPower: 0.75 },
};
const SPEED_IV_STRENGTH = 1.0; // 個体値(spd 0.8〜1.2)が移動速度に効く強さ (1=±20%そのまま)
const ENEMY_SPEED_JITTER = 0.12; // 敵は個体値が無いので±この割合のランダム差で個体差を出す
function moveArchetype(sp) {
  if (!sp) return 'mid';
  if (sp.box === 'heavy' || sp.family === 'golem' || sp.role === 'tank' || sp.role === 'wall') return 'heavy';
  if (['slime', 'bird', 'insect', 'spore', 'object'].indexOf(sp.family) >= 0) return 'light';
  return 'mid';
}

// 途切れない乱戦 (B方式): 前方に常に一定数の敵がいるよう、減ったら前方から随時補充
// する。閾値・間隔は全部ここで調整できる。
const SPAWN = {
  baseCount: 2, // 同時存在数の下限 (序盤)
  perStage: 5, // 何ステージごとに +1 するか
  maxCount: 5, // 同時存在数の上限
  intervalMs: 600, // 補充の最短間隔 (一気に湧かずトリクル供給)
  aheadMin: 300, // プレイヤーから最低この距離前方 (画面右手前〜外) に湧く
  spacing: 54, // 連続で湧くときの前後間隔
  jitter: 40, // 湧き位置の揺らぎ
};
// 乱戦中、近接の仲間がプレイヤーから離れすぎないよう束ねる範囲 (隊の分離防止)。
// この帯の外までは追わず、敵が入ってくるのを待つ。
const COMBAT = {
  allyLeashFront: 100, // プレイヤーより前へ出られる上限
  allyLeashBack: 90, // プレイヤーより後ろへ下がれる上限
  rearMargin: 40, // これより後方に敵がいる間はプレイヤーは前進しない (置き去り防止)
  bodyGap: 40, // 接敵時に敵と近接陣が保つ最小の前後間隔 (すり抜け防止; <最小reach)
  separatePush: 300, // すり抜け補正で敵を前へ寄せる上限速度(px/s)。通常戦闘は補正量0で無影響。
  // 味方復活等で前線基準(minX)が跳ねた時、敵を一気にワープさせず数フレームで滑らかに押し戻す(=がくん防止)
};

// ステージ終端ボス: 地域の出現プール中の最高レア敵をベースに、サイズ1.5倍・ステータス
// 強化したもの。窓に収まらない場合はサイズをクランプ (ズームアウトはしない)。倍率・
// 出現条件はすべてここで調整できる。出現条件 = 通常敵を killsToClear 体倒したら。
const BOSS = {
  hpMul: 10, // HP倍率(2分ステージの山場; 雑魚は軽いぶんボスで手応え。旧6・仮値)
  hpMulPerTier: 2, // 地域深度ごとにHP倍率+この値(後半ステージのボスほど硬い)。実効=hpMul+tier*this
  atkMul: 4.0, // 攻撃力倍率。雑魚atk down(base16→6)を補い、ボスは手応えを維持(単体なので群れ集中死にならない・仮値。旧1.8)
  scale: 1.5, // サイズ倍率 (大柄ベースは窓に収まりきらないので少しはみ出しを許容して拡大)
  topMargin: -24, // 頭頂の許容上限 (負=画面上端より上にこれだけはみ出してよい)。HPバー/上端と
  // 多少被ってよい前提にし、元から大きいボスもちゃんと拡大されるようにする
  knockMul: 0.25, // ボスは重いのでノックバックを弱める
  auraColor: 0xff3355, // 強調用のアウトライン色 (ボスと分かる縁取り)
  auraAlpha: 0.5,
};
// 周回ラストボス「うつし身」= 主人公(hagumay)の色反転クローン。1周の最終ステージ(=STAGE.total)に出現し、
// その時点のメインキャラ実効ステ(装備/パッシブ/Lv込み)を mul 倍にした性能。ソロでは詰み=育てた仲間で削り切る設計。
const MIRROR_BOSS = {
  mul: 1.5, // 主要ステ(HP/物攻/魔攻/物防/魔防)の倍率。攻速/クリは主人公と同値(忠実な1.5倍ミラー)
  name: 'うつし身のメイ', // ボスバー/バナー表示名
  auraColor: 0x8a4fff, auraAlpha: 0.9, // 反転の主張(紫のアウラ)
  reward: true, // 撃破時に特別報酬(格上装備の確定ドロップ)
};
// ボス戦: ボスと同系統(family)の雑魚を継続的に湧かせ、「単騎への袋叩き」を緩和(ボスに供回りを付ける)。
// お供は通常雑魚より少し弱め=足止め/削り役。ミラー(family無し)はバイオームの雑魚をお供に。
const BOSS_ADDS = {
  enabled: true,
  intervalMs: 2600, // お供の湧き間隔
  maxAlive: 4,      // 同時に出るお供の上限(ボス除く)
  perSpawn: 1,      // 1回に湧く数
  hpScale: 0.7, atkScale: 0.85,
};
const BOSS_OVERRIDE = {};

// 固有技(skillType)ごとの攻撃挙動。range=立ち距離(小=前/大=後ろ), cdMul=攻撃間隔倍率。
// charge=踏み込み近接 / flurry=その場連打(高頻度) / orb=遠隔の弾 / field・ult=今は暫定近接。
// field/ult の本来の挙動(設置・大技)は後STEPで差し替える前提のプレースホルダ。
// kb=この技が与えるノックバックの倍率 (技ごとの吹き飛ばし幅。最終量は攻撃側の kbPower と
// 被弾側の kbMul も掛かる)。重い一撃ほど大きく、連打や弾は小さめ。
const SKILLS = {
  charge: { range: 66, cdMul: 1.0, lunge: 22, kb: 1.25 }, // 前衛物理: 踏み込んで殴り、しっかり飛ばす
  flurry: { range: 58, cdMul: 0.5, lunge: 8, kb: 0.4 }, // 物理DPS: 高頻度・小さい踏み込み・吹き飛ばし少
  field: { range: 70, cdMul: 1.0, lunge: 18, kb: 0.9 }, // 設置(STEP7-b)。非setterは暫定近接
  ult: { range: 72, cdMul: 1.2, lunge: 24, kb: 1.8 }, // 大技: 大きく吹き飛ばす
  orb: {
    range: 240, cdMul: 1.15, projSpeed: 360, hitR: 16, bulletScale: 0.5, life: 2.0, kb: 0.7,
    allyTex: 'fx_starlight', allyFx: 'starlight', enemyTex: 'fx_galaxy', enemyFx: 'galaxy',
  }, // 後衛遠隔: 後方から前方の敵へ弾(weapon-fx)を撃つ
};
// サポート/設置型の簡易攻撃: 設置(回復/鈍足)は持ち場で続けつつ、攻撃手段ゼロを解消する
// ため魔法(orb)型より弱い魔法弾も撃つ。noDirectAttack(金銀)は対象外(専用挙動は後STEP)。
const SUPPORT_SHOT = {
  range: 360, // 射程。設置型は後方の持ち場から動かないので、前線の敵に届く長さが要る
              // (魔法型 orb は射程240だが前進して撃つ。こちらは据え置きのため長め)
  dmgMul: 0.45, // 威力 = atk × これ (魔法型=1.0 より弱い)
  cdMul: 1.5, // 連射間隔 = interval × これ (やや遅い)
  kb: 0.35, // 吹き飛ばしも控えめ
  scale: 0.4, speed: 320, hitR: 14, life: 1.8, // 弾は小さめ・短射程寿命
  allyTex: 'fx_nova', enemyTex: 'fx_nova_pink', fx: 'nova', // 柔らかいノヴァ弾
};
const DEFAULT_SKILL = 'charge'; // 主人公・skillType未設定のフォールバック
const LUNGE_TIME = 0.28; // 踏み込み(体当たり)の往復にかける秒数。大きいほどゆったり見える

// field(設置): support→回復エリア / ailment→鈍足エリア。効果量・範囲・持続は全部ここ。
// エリアは一定時間で消え、設置者の前エリアが消えたらCT明けに再設置する。
const FIELD = {
  // fill=塗り(薄), ring=外周の輪郭(濃いめで境界をはっきり見せる)。回復=ミント/鈍足=紫。
  heal: { radius: 92, duration: 4.0, hps: 6, color: 0x5effc0, fillAlpha: 0.26, ring: 0xb4ffe0, ringAlpha: 0.9 }, // hps=毎秒回復量。味方に作用
  slow: { radius: 82, duration: 4.0, mul: 0.5, color: 0xb060e0, fillAlpha: 0.26, ring: 0xe0b0ff, ringAlpha: 0.9 }, // 移動/攻撃速度 ×mul。敵に作用
  slowAheadX: 90, // ailment がターゲット不在時に前方へ置く距離
  bandH: 30, // 表示エリアの楕円の縦幅 (地面に敷く帯)
  ringW: 2, // 外周ラインの太さ
  depth: 8, // ユニット(10+)より後ろ・前景/地面より前 (帯がキャラの足元に敷かれる)
};
// ★4 場効果(オーラ)の見た目。設計の歯止め: キャラ周辺に寄せ・控えめ半透明・範囲は広げすぎない。
// 効果量/範囲は collection の PASSIVE_DEFS[*].t4 (変数管理)。ここは色と表示の濃さ・奥行きのみ。
const AURA = {
  depth: 7, bandH: 26, fillAlpha: 0.16, ringAlpha: 0.5, // 薄い塗り＋細い色リングで色は分かるが氾濫しない
  color: { grace: 0x5effc0, guard: 0x6ab0ff, swift: 0xffe14b, greed: 0xffc24b }, // 緑/青/黄/金
  burst: { power: 0xffd24b, crit: 0xff7b6b, erode: 0xb060e0, vigor: 0x6ab0ff }, // 発火リングの色
};
const AURA_ORDER = { grace: 0, guard: 1, swift: 2, greed: 3 }; // 同心リングの内側へのずらし順

// ult(大技): 長CT・溜め・前方範囲の高威力一撃。CT中は近接で軽く殴る。今回は汎用1種を
// 全 ult 持ちで共用 (技別の落岩/ビーム/メテオ等は後STEP)。全て変数管理。
const ULT = {
  cdMul: 6, // 大技CT = 通常interval × これ (長い)
  windup: 0.45, // 溜め(予備動作)の時間
  radius: 96, // 前方範囲の半径
  dmgMul: 4.0, // 威力 = atk × これ (派手盛りOK枠)
  aheadX: 72, // ターゲット不在時に前方へ範囲を置く距離
  windupLunge: 10, // 溜めの引き(後方へ)
  castLunge: 30, // 発動の踏み込み(前方へ)
  color: 0xffd24a, // 味方の大技エフェクト色 (ゴールド)
  enemyColor: 0xc060ff, // 敵の大技エフェクト色 (紫)
};
// 味方が固有技(大技)を発動できる最小レアリティ。これ未満の仲間は技データを持っても発動せず通常攻撃のみ。
// (敵はボスのみ発動=別ゲート)。設計: 広範囲の大技は最上位キャラの特権。
const ULT_ALLY_MIN_RARITY = 4;
// 大技の実効半径の上限。当たり判定(±radius)と見た目(scale=radius/64)の両方に適用。
// cap以下のスキルは素通し(見た目=判定で一致)。超えるスキル(dragon132/datten150/yamidra220等)は
// ここで頭打ち=全画面級が大きくなりすぎ(scale≒3.4)るのを抑え、判定もエフェクトに合わせて狭める。
const ULT_MAX_RADIUS = 96; // scale上限 = 96/64 = 1.5倍。数値を上げれば大技が大きく＆判定も広く。

// --- combat stats (hard-coded for now; tuning expected) ---
// NOTE: cooldowns are kept long (~1s) so the independent rhythms and the
// hit-stun extension are easy to watch; shorten later for real tempo.
// 主人公・敵の素ステータス(9種体系)。仲間は collection.js のロール別テンプレから算出、
// こちらは主人公/敵ぶん。物理(atk/def)・魔法(magic/magicRes)・クリ(critRate/critDmg) を持つ。
// atkSpd は攻撃頻度ステータス。素の値 12.5 で interval=1.4-12.5*0.04=0.9秒 (従来の cooldown を保つ)。
// クリティカルの既定値 (critRate/critDmg が個体に無い場合の fallback。PLAYER/ENEMY_STATS も同値)。
const CRIT_DEFAULT = { rate: 5, dmg: 150 };
const PLAYER_STATS = { maxHp: 40, atk: 13, def: 7, magic: 8, magicRes: 6, cooldown: 0.9, atkSpd: 12.5, critRate: 5, critDmg: 150 }; // 味方base相当へ(旧hp100等)。×levelMul×PLAYER_SCALE_MUL(1.2)で味方の約1.2倍。仮値
const PLAYER_SCALE_MUL = 1.2; // プレイヤーを味方(ROLE_TEMPLATE飽和カーブ)に揃えつつ主人公らしくやや強く(仮値)。hp/atk/def/magic/magicRes に適用
// NOTE: 敵ステは全種族一律(enemyStatsForStage でステージ倍率のみ)。種族/レアによる敵ステ差は
// 未実装。将来「大きい敵ほど硬い」を復活させるなら ENEMY_STATS に species 倍率を掛ける形で別途検討
// (旧 species base:{} は死にコードのため撤去済み)。
const ENEMY_STATS = { maxHp: 70, atk: 6, def: 8, magic: 6, magicRes: 8, cooldown: 1.1, critRate: 5, critDmg: 150 }; // atk/magic を約1/3へ(ホード=前衛が溶けない・仮値。旧atk16/magic16)。HP/def据え置き=撃破感
// ダメージ計算の集約パラメータ(物理/魔法共通の軽減カーブ)。装備STEPではここに affix を乗せる。
const COMBAT_CALC = {
  mitK: 80, // 軽減の効き: ダメージ ×= mitK/(mitK+耐性)。耐性=mitK でダメージ半減。小さいほど防御が強い
  minFrac: 0.15, // どれだけ硬くても素ダメージのこの割合は必ず通す(完全無効化を防ぐ)
  minDamage: 1, // 最終ダメージの下限 (0ダメージを防ぐ)
  subMul: 0.3, // 反対ステ由来サブダメの倍率(仮値)。物理攻撃はmagic源/魔法攻撃はatk源で低倍率の追加ダメ=死にステ解消。0で完全に無効(回帰確認用)
};
// 属性定義(第2段)。今は「サブダメの属性別倍率差」だけ。相性/デバフ/防御無視/表示色は第3段でここに拡張。
// 全て neutral 相当(subMul=1.0)なら第1段と完全に同一ダメージ(回帰)。未定義キーは 1.0 フォールバック。
const ELEMENT_DEFS = {
  // resistIgnore(第3段-B1): サブダメの防御減衰で耐性を何割無視するか(0=通常/1.0=完全無視)。未指定=0。仮値。
  // status(第3段-B2): 命中時に相手へ付与する状態異常 {key,dur,mag}。効果の中身はB3(mag の意味もB3で確定)。dur/mag仮値。
  neutral: { subMul: 1.0 },
  fire: { subMul: 1.3, status: { key: 'burn', dur: 3, mag: 4 } }, // 炎: 燃焼(DoT)。mag=毎秒ダメ(仮)
  ice: { subMul: 1.0, status: { key: 'slow', dur: 2.5, mag: 0.6 } }, // 氷: 鈍足。mag=slowMul目標(仮)
  thunder: { subMul: 1.0, resistIgnore: 0.5 }, // 雷: 耐性を半分無視(軽い貫通)。状態異常なし
  dark: { subMul: 1.0, resistIgnore: 1.0 }, // 闇: 防御減衰を完全無視(subResist=0で素の威力)。状態異常なし
  holy: { subMul: 1.0, status: { key: 'mres', dur: 3, mag: 0.7 } }, // 聖: 魔防ダウン。mag=magicRes倍率(仮)
};
// 属性相性(第3段-A)。ELEMENT_MATCHUP[攻撃属性][相手属性] = サブダメ倍率(仮値)。載っていない組み合わせ・
// neutral絡みは既定 1.0。炎⇔氷=1.5(対立の弱点突き) / 闇⇔聖=1.5 / 雷→闇聖=1.2・炎氷→雷=1.2(中間)。
const ELEMENT_MATCHUP = {
  fire: { ice: 1.5, thunder: 1.2 },
  ice: { fire: 1.5, thunder: 1.2 },
  thunder: { dark: 1.2, holy: 1.2 },
  dark: { holy: 1.5 },
  holy: { dark: 1.5 },
  // neutral(攻撃側/相手側とも)・上記以外は 1.0 フォールバック
};

// --- knockback physics + tempo advantage (world units / seconds) ---
// The victim is LAUNCHED with an initial speed (impulse) and decelerates via
// friction, so it flies back softly and settles — a "pyon" pop rather than a
// hard teleport. A small vertical hop sells the bounce (Y is cosmetic). While
// it still has launch speed the victim doesn't self-approach; the attacker
// chases to re-close.
const KNOCK = {
  impulse: 560, // initial knockback speed (world units/sec); higher = flies further
  maxVel: 620, // 吹っ飛び速度の上限。複数の味方が同じ敵を同時に殴っても衝撃が累積して
  // 吹っ飛ばないよう、1発ぶん強度あたりで頭打ちにする
  friction: 8.5, // velocity decay per second; lower = flies further / lingers
  follow: 10, // attacker's small instant step forward to chase
  hopHeight: 13, // visual vertical pop, px
  hopDuration: 0.32, // seconds for the up-and-down hop arc
  recoilCutoff: 60, // |velocity| below this = recoil over, victim resumes approaching
  stunExtend: 0.28, // seconds added to the victim's next cooldown per hit
  stunCap: 0.5, // ヒットスタンで次攻撃CTを戻せる上限(秒)。連打されてもCTはここまでしか伸びず、
  // ノックバック中でも必ず少しずつ溜まり続ける → 一方的なハメを防ぎ、いずれ反撃できる
};

// --- camera follow ---
// FOLLOW_SPEED/CATCHUP_SPEED are exponential approach rates (per second):
// higher = snappier, lower = laggier. EDGE_MARGIN is how close (px) the player
// may get to a screen edge before the camera switches to the fast catch-up.
const CAM = {
  FOLLOW_SPEED: 3.8, // normal, gentle trailing follow
  CATCHUP_SPEED: 16.0, // emergency follow when the player nears a screen edge
  EDGE_MARGIN: 170, // px from either screen edge that triggers catch-up
  casterPanCap: 300, // 後方キャスト時のカメラ最大パン速度(px/s)。前線入替/ステージ入場でのアンカー跳びを滑らかに(がくん防止)。近接時は無効=従来通り
  // Negative = camera starts AHEAD of the party, so the player (and pets) appear
  // at the left edge and slide in toward centre as the camera catches up.
  // screenX at spawn = START_BEHIND + VIEW_W/2  (-300 + 280 = -20, just off-left).
  START_BEHIND: -300,
  ENTER_TO_SCREEN_X: 272, // entrance ends once the player has walked in to here
};

const PLAYER_DOWN_DELAY = 1.5; // seconds the player stays "down" before reviving
const REVIVE_DELAY = 20; // 仲間がやられてから復活するまでの秒数。その間は戦闘から外れ、編成も外せない

// --- party / formation (STEP 5: allies auto-join behind the player) ---
const PARTY_MAX = 4; // 編成枠 (max allies; must match collection.js)
const FORMATION = {
  gap: 30, // 隊列の前後間隔 (狭めの密集隊形; tweakable)
  follow: 11, // バネ追従レート。移動中は密に追従し列が広がらない
  maxSpeed: 400, // 追従速度の上限。前進(340)には追いつけ、戦闘終了時の大きな寄せだけ
  // 速度を抑えてギュンとならず滑らかに収める (上限>前進速度なので普段は列が広がらない)
  tierGap: 46, // 段ごとの前後間隔 (combat formation; tweakable)
  sameTierGap: 30, // 同じ段に複数いる時の前後微差 (overlap avoidance)
  holdSlack: 24, // 待機段の許容ズレ。この範囲内は位置を直さない (厳密に揃えず独立して見せる)
  // サポート(設置型)は後方でどっしり構える: 許容ズレを大きく・追従を鈍くして、前線の
  // 小刻みなアンカー移動には連動せず、隊列が大きく動いた時だけついてくる。
  supportSlack: 58, // サポートのアンカー追従の許容ズレ (大きいほど動かない)
  supportFollow: 4, // サポートのアンカー追従レート (小さいほど鈍く反応)
};
// ロール順の前後配置: role -> 段 (1=最前/敵に最も近い … 5=最後尾)。隊列スロット
// (allyHoldX) の前後位置に使う。攻撃挙動・射程は skillType(SKILLS) 側で決まる。
const PLAYER_TIER = 2; // 主人公は「前列(近接)」相当
const ROLE_TIER = {
  tank: 1, wall: 1, physical: 2, allround: 2, ailment: 3, magic: 4, support: 5,
};
// STEP6 range system: a unit's "range" is its standing distance from the foe.
const PLAYER_RANGE = 60;

// special(アクセのロール変化) の配線表。アクセ item.special に入れる「キー文字列」→ プレイヤーの
// role/skill/ranged/setter/fieldKind の対応。attackRange/interval は SKILLS 側から実行時に導出し
// 数値の二重定義を避ける。器-1では magic/support を後続コミット(1b/1c)で追加。位置取りは据え置き(器-2)。
const SPECIAL_DEFS = {
  // magic: 後方から魔球。orb は fireOrb→computeHit({magic:true}) で magic 参照 (PLAYER_STATS.magic)。
  // statMul(効果-1): orbが読む magic を上げ atk を下げる(魔導寄り)。※乗算・仮値。調整はレベルデザイン。
  magic: { role: 'magic', skill: 'orb', ranged: true, setter: false, statMul: { magic: 1.5, atk: 0.5 }, ringColor: 0x4aa8ff, label: '魔道化' },
  // support: 回復フィールド設置。setter=field(heal) で placeField(味方側・プレイヤー中心)＋updateFields
  // が actors()(プレイヤー＋仲間)を範囲回復。回復量は FIELD.heal.hps × graceMul (magicは読まない)。
  // statMul(効果-1): 回復ソースの graceMul を上げ(回復寄り)＋生存の maxHp/def を上げ atk を下げる。※乗算・仮値。
  // ringColor(昇華): 戦闘中の足元ロールリング色 (magic=青 / support=緑)。
  support: { role: 'support', skill: 'field', ranged: false, setter: true, fieldKind: 'heal',
    statMul: { graceMul: 1.4, maxHp: 1.15, def: 1.1, atk: 0.5 }, ringColor: 0x5fe06a, label: '聖具化' },
};
// UI(inventory)がラベルを参照する単一ソース。ロールが増えても SPECIAL_DEFS を直すだけで全UIに反映。
window.SPECIAL_DEFS = SPECIAL_DEFS;
// caster(magic/support)ロール時の後方位置取り (器-2)。前線仲間からの後退距離とバネ追従。値は変数。
const SPECIAL_POS = {
  rearOffset: 96, // 前線仲間より後方へ下がる距離 (worldX)
  rearSlack: 20, // この範囲内は寄せない (小刻みに動かさない)
  rearFollow: 6, // 後方位置へのバネ追従レート (大きいほど機敏)
  snapThreshold: 40, // アンカーが1フレームでこれ以上動いた=不連続(復帰/ステージ入場)。前進ドライバの加速だけリセット
  glideSpeed: 210, // 後方位置への再配置の上限速度(px/s)。スナップ(一気移動)せず一定速で滑らかに戻す=がくん防止
};
// 昇華: caster ロールの足元リング(色のみ・追従)。★4オーラ(AURA)と同じ足元描画・可視制御に乗せる。
const ROLE_RING = {
  w: 42, // 楕円の横幅(px)。★4オーラ(bandH26)より一回り小さくして重なっても濁らせない
  bandH: 13, // 楕円の縦(平たさ)
  fillAlpha: 0.13, // 薄い塗り
  ringAlpha: 0.85, // 外周リング(色がはっきり分かる)
  depthOffset: -0.2, // AURA.depth の少し下 (★4オーラが上に来て濁らない)
};

// キャラ重なり時の視認性(B-1): 各ユニットのすぐ奥に放射グラデ半透過フィルターを追従させ、後ろに重なった
// キャラだけをかすませる。重なり判定は不要(depthの前後で自動)。同型どうしの重なり(密集ホードの主因)にも
// 効かせるため、drawUnit で型バンド(敵10/味方20/Player30/ボス56)内も screenX 順に個別depth化する。
const DEPTH_SORT = {
  range: 8, // バンド内の位置順オフセット幅(手前=画面左=大depth)。バンド間隔10未満に収める(敵[10,18]等)
  outlineBehind: 0.006, // アウトラインを本体のすぐ奥へ(動的depth化に追従。同型重なりでも自分の縁として付く)
};
const HAZE = {
  color: 0x0a1220,   // 暗めの影風(どんな背景でもコントラストが出て奥のキャラが沈む)。白にしたい場合 0xffffff
  alpha: 0.45,       // 中心の最大不透明度(端はグラデで0へ)。重なった奥のキャラが分かる強さ(実背景で調整)
  scale: 1.0,        // 本体スプライト幅に対する倍率(かすませ範囲)。小さいほど各キャラに密着した狭い範囲
  aspectY: 0.9,      // 楕円の縦つぶし(横広めにして隣接キャラも拾う)
  yOffsetFrac: 0.5,  // 本体高さのどこを中心にするか(0=足元,1=頭上)。0.5=胴
  behind: 0.012,     // 本体depthのすぐ奥(自分のアウトライン0.006より更に奥)に置く。こうしないと自分の輪郭を
                     //   覆って自キャラまでかすむ。後ろに重なったキャラだけを覆う(<同型の最小ギャップ)
  bossAlphaMul: 0.3, // ボスは最前列で後方全体に効くため弱める(0で無効化も可)
  texSize: 128,      // 放射グラデテクスチャの解像度
};

class BattleScene extends Phaser.Scene {
  constructor() {
    super('battle');
  }

  preload() {
    // Load each strip as a spritesheet sliced into frameW x frameH cells.
    for (const cfg of Object.values(SPRITES)) {
      if (cfg.recolorOf) continue; // 色違いは元スプライト(同key)を共有=二重ロード不要
      for (const [name, a] of Object.entries(cfg.anims)) {
        this.load.spritesheet(cfg.key + '_' + name + '_tex', a.file, {
          frameWidth: cfg.frameW,
          frameHeight: cfg.frameH,
        });
      }
    }
    for (const map of MAPS) {
      if (!map.layers) continue; // map_2 biomes draw their own layers internally
      for (const layer of map.layers) this.load.image(layer.key, layer.file);
    }
    // 固有技(必殺技)の属性エフェクト (要素別バースト・64px×12frame)。誰が何属性の技を撃ったか一目で分かる。
    for (const el of ['fire', 'ice', 'thunder', 'dark', 'holy']) {
      this.load.spritesheet('fx_unique_' + el, '../assets/effects/unique_' + el + '_sheet.png', { frameWidth: 64, frameHeight: 64 });
    }
    // 大技(ult)の作り直し版 (128px×16frame)。固有技発動時に、スキル定義の fx(meteor/combo)で再生。
    for (const key of ['ult_fire_meteor', 'ult_fire_combo', 'ult_ice_meteor', 'ult_ice_combo', 'ult_thunder_meteor', 'ult_thunder_combo', 'ult_dark_meteor', 'ult_dark_combo', 'ult_holy_meteor', 'ult_holy_combo', 'ult_neutral_meteor', 'ult_neutral_combo']) {
      this.load.spritesheet('fx_' + key, '../assets/effects/' + key + '_sheet.png', { frameWidth: 128, frameHeight: 128 });
    }
    // 汎用ヒット(打撃)エフェクト (32px×8frame)。近接命中の接触点で再生。
    this.load.spritesheet('fx_hit_v1', '../assets/effects/hit_v1_sheet.png', { frameWidth: 48, frameHeight: 48 });
    // 近接ヒットの別種(32px)。family→種の割り当て(HIT_BY_FAMILY)で使い分け。
    for (const key of ['hit_flash', 'hit_spark', 'hit_ring', 'hit_slash', 'hit_star'])
      this.load.spritesheet('fx_' + key, '../assets/effects/' + key + '_sheet.png', { frameWidth: 32, frameHeight: 32 });
    // 状態異常オーバーレイ (64px・キャラに重ねて常時ループ)。状態付与中だけ表示。
    for (const key of ['status_burn', 'status_freeze', 'status_shock', 'status_poison', 'status_weaken', 'status_vulnerable']) {
      this.load.spritesheet('fx_' + key, '../assets/effects/' + key + '_sheet.png', { frameWidth: 64, frameHeight: 64 });
    }
    // 戦闘フィードバック: 会心(48px)・撃破(48px)。命中/撃破の瞬間に1回再生。
    this.load.spritesheet('fx_critical', '../assets/effects/critical_sheet.png', { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('fx_ko', '../assets/effects/ko_sheet.png', { frameWidth: 48, frameHeight: 48 });
    // 魔法弾(orb)＋着弾(nova)。属性色は attacker.element で選択、無属性はアーケイン。32px。
    for (const base of ['magic_orb', 'magic_nova']) {
      this.load.spritesheet('fx_' + base, '../assets/effects/' + base + '_sheet.png', { frameWidth: 32, frameHeight: 32 });
      for (const el of ['fire', 'ice', 'thunder', 'dark', 'holy'])
        this.load.spritesheet('fx_' + base + '_' + el, '../assets/effects/' + base + '_' + el + '_sheet.png', { frameWidth: 32, frameHeight: 32 });
    }
    // 支援(回復/シールド・64px) と フィールド(回復/鈍足エリア・96px) と レベルアップ/勝利(64px)。
    for (const key of ['heal', 'shield', 'levelup', 'victory'])
      this.load.spritesheet('fx_' + key, '../assets/effects/' + key + '_sheet.png', { frameWidth: 64, frameHeight: 64 });
    for (const key of ['field_heal', 'field_slow'])
      this.load.spritesheet('fx_' + key, '../assets/effects/' + key + '_sheet.png', { frameWidth: 96, frameHeight: 96 });
    // 装備アイコン(64px): ドロップ演出で中身をアイコン表示するため全タイプを読み込む。
    // キーは 'eqicon_'+item.icon (=slot_type)。iconPath と同じパス。
    if (window.Equipment && window.Equipment.SLOT_TYPES) {
      const ST = window.Equipment.SLOT_TYPES;
      for (const slot in ST) for (const type in ST[slot]) {
        const key = slot + '_' + type;
        this.load.image('eqicon_' + key, '../assets/equipment/' + key + '.png');
      }
    }
    // レア枠(96px): ドロップ演出でアイコンの周りに重ねる。キーは 'eqframe_'+rarity。
    for (const r of (window.Equipment && window.Equipment.RARITIES) || ['common', 'magical', 'rare', 'epic', 'legendary', 'mythic'])
      this.load.image('eqframe_' + r, '../assets/ui/frame_' + r + '.png');
    // Don't crash silently if an asset is missing — log and continue.
    this.load.on('loaderror', (file) => {
      // eslint-disable-next-line no-console
      console.error('[TBH] failed to load sprite:', file && file.src);
    });
  }

  create() {
    this.buildAnims();
    AttackFx.generate(this); // build the attack-effect textures/anims once
    if (window.TreasureFx) window.TreasureFx.generate(this); // ドロップの宝箱ドットアニメを用意
    this.buildUniqueFxAnims(); // 固有技の属性エフェクト(fire/ice/thunder/dark/holy)のアニメを登録
    this.bullets = []; // 飛翔中の orb 弾 (weapon-fx)
    this.fields = []; // 設置中の field エリア (回復/鈍足)
    this.ensureWfx(); // weapon-fx の弾テクスチャを生成 (module 読込が遅れたら fireOrb で再試行)

    // --- セーブ復元 (あれば): Collection/Equipment を戻し、進行データを取得 (無ければ null=新規) ---
    const restored = window.Save && window.Save.restoreState ? window.Save.restoreState() : null;

    // --- stage / map / level state ---
    this.stage = (restored && restored.stage) || (window.tbh && window.tbh.startStage) || 1;
    this.stage = Math.max(1, Math.min(STAGE.total, this.stage)); // 旧65セーブ等を1周(45)以内へクランプ
    this.difficulty = Math.max(0, Math.min(DIFFICULTY_MUL.length - 1, (restored && restored.difficulty) || 0)); // 0=ノーマル。旧セーブ(なし)は0
    this.mapIndex = mapIndexForStage(this.stage);
    this.stageKills = (restored && restored.stageKills) || 0;
    this.loopStage = false; // farm mode: replay the current stage instead of advancing
    this.debugMode = false; // debug: invincible + 3-hit kills + all stages unlocked
    this.level = Math.min(LEVEL_CAP, (restored && restored.level) || 1); // Lv99超の旧セーブはクランプ
    this.xp = (restored && restored.xp) || 0;
    this.bgTime = 0; // animation clock for live scenery (lava/ocean)
    this.elapsedSec = 0; // real-time clock for map_2/3 anims (init before first draw)
    this.buildBackground(this.mapIndex);

    // --- player (pink), facing +X (enemy is to its right) ---
    this.player = this.makeUnit({
      worldX: MOVE.PLAYER_START_X,
      speed: MOVE.PLAYER_SPEED,
      stats: PLAYER_STATS,
      sprite: SPRITES.hagumay,
      facing: +1, // attacks toward +X
      attackRange: PLAYER_RANGE,
      depth: DEPTH.player, // main character always drawn in front of the others
    });
    if (restored && typeof restored.worldX === 'number') this.player.worldX = restored.worldX; // 前進位置を復元
    // メインキャラのパッシブ4枠 (仲間個体は Collection 側、メインは進行データに保存)。
    this.playerPassives = (restored && Array.isArray(restored.playerPassives))
      ? restored.playerPassives.slice(0, 4) : [null, null, null, null];
    while (this.playerPassives.length < 4) this.playerPassives.push(null);
    this.applyPlayerStats(true); // 素ステ+レベル+装備+パッシブでステータス確定 + 満タン
    // 固有技(必殺技): 主人公は family が無いので既定の固有技を1つ持つ(器・仮効果)。ゲージは baseInterval 確定後に初期化。
    this.player.hitFx = PLAYER_HIT; // 主人公の近接ヒット
    this.player.uniqueSkill = (window.Collection && window.Collection.DEFAULT_UNIQUE) || null;
    this.player.canUlt = true; // 主人公は最上位キャラ扱い=常に大技を発動できる(レアゲート対象外)
    if (this.player.uniqueSkill) {
      this.player.ultCdMax = this.player.baseInterval * (this.player.uniqueSkill.cdMul || ULT.cdMul);
      this.player.ultCd = this.player.ultCdMax;
    }
    // 装備の着脱でプレイヤーのステータスを即再計算 (装着が戦闘に反映される)
    if (window.Equipment && window.Equipment.onChange) {
      window.Equipment.onChange(() => this.applyPlayerStats(false));
    }

    // --- foes stream in from ahead (continuous spawn via maintainSpawns) ---
    this.defeated = (restored && restored.defeated) || 0;
    this.enemies = [];
    this.boss = null; // 現在のステージ終端ボス (居ない間は null)
    this.bossDefeated = false; // このステージのボスを倒したか
    this.makeBossBar(); // 上部固定のボス専用HPバー (初期は非表示)
    this.beginAdvance(); // arms continuous spawning (state set to 'entering' below)
    // 'entering' = walking in from the left; 'fighting' = continuous brawl (foes
    // stream in from ahead); 'clear'/'exiting' = stage end; 'down' = player defeated
    this.state = 'entering';
    this.timer = 0; // generic countdown (player revive)

    // --- camera (world X shown at the centre of the screen) ---
    this.cameraX = this.player.worldX - CAM.START_BEHIND;

    this.phase = 'approach'; // 'approach' | 'inRange' (for the UI)

    // --- UI ---
    this.stageText = this.add.text(100, 6, '', {
      fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
      fontSize: '12px',
      color: '#eaf6f2',
      stroke: '#0d2229',
      strokeThickness: 3,
    });
    // 常時表示のステージ番号 (戦闘画面 左上)。stageText はデバッグ表示に使われるため別オブジェクトにする。
    this.stageHud = this.add.text(6, 5, '', {
      fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
      fontSize: '12px', color: '#fff0c0', fontStyle: 'bold', stroke: '#3a1c00', strokeThickness: 4,
    }).setDepth(44);
    this.updateStageHud();
    this.statusText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, '', {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '20px',
        color: '#ff8080',
        fontStyle: 'bold',
        stroke: '#0d2229',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setVisible(false);
    // brief banner shown when a new stage / map begins (display-accent font)
    this.bannerText = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 6, '', {
        fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '18px',
        color: '#ffb020', // 薄い黄色だと見にくいので濃いめの琥珀色に
        fontStyle: 'bold',
        stroke: '#3a1c00',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(45)
      .setVisible(false);
    // "STAGE CLEAR!" celebration banner (separate object so it can pop/animate)
    this.clearText = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 8, 'STAGE CLEAR!', {
        fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '24px',
        color: '#ffb020', // 濃いめの琥珀色で視認性UP
        fontStyle: 'bold',
        stroke: '#3a1c00',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(46)
      .setVisible(false);

    this.maxStageReached = Math.min(STAGE.total, Math.max((restored && restored.maxStageReached) || 0, this.stage)); // 復元or現在。旧65セーブは45へクランプ
    window.TBHGame = this; // expose to the DOM UI (inventory / stage select)

    // debug commands (window must have focus, e.g. after clicking the band/menu):
    //   Ctrl+Shift+D … 無敵/3HIT/全開放トグル (toggleDebug)
    //   Ctrl+Shift+K … 全仲間の欠片を10個ずつ付与 (debugGrantShards)
    // どちらも window.TBHGame.<method>() でコンソールからも呼べる。
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault();
        this.toggleDebug();
      } else if (e.ctrlKey && e.shiftKey && (e.key === 'K' || e.key === 'k')) {
        e.preventDefault();
        this.debugGrantShards();
      }
    });

    // --- party: released individuals auto-join the formation behind the player ---
    this.allies = [];
    this.partyMax = PARTY_MAX;
    if (window.Collection && window.Collection.onChange)
      window.Collection.onChange(() => this.syncParty());
    this.syncParty();
    // dev: TBH_PARTY=1 force-releases one ally at start (skips the 10-shard grind)。
    // セーブ復元時は二重付与を避けるためスキップ。
    if (!restored && window.tbh && window.tbh.devParty && window.Collection) {
      window.Collection.grantOrb('accmarl'); // dev: instant-recruit one ally
      this.syncParty();
    }
    // 最序盤救済(D): 新規ゲーム開始時に初期仲間 crow_black(メイ友・黒)を1体付与＆編成。
    // 開始直後メイン1体だと敵atkが全集中して溶けるため、最小パーティ(メイン+crow_black)で導入する。
    // crow_black は rarity1 の通常仲間(BONUS_ENEMY/進化除外ではない)ので味方として普通に攻撃・被弾・成長する。
    // grantOrb が付与＋自動編成(deployUid)まで一括で行う。!restored ガードで復元時は再付与しない(オートセーブで永続)。
    if (!restored && window.Collection && window.Collection.grantOrb) {
      window.Collection.grantOrb('crow_black');
      this.syncParty();
    }
    // dev: TBH_SPECIAL=1 でロール変化(special)アクセを最初から所持 (装備タブで着脱してロール切替を確認)。
    // 冪等付与なので復元時でも重複しない。本番の入手手段ではない。
    if (window.tbh && window.tbh.devSpecial && window.Equipment && window.Equipment.debugGrantSpecial) {
      window.Equipment.debugGrantSpecial();
    }

    // dev background-snapshot mode: hide every sprite/HUD so only the biome
    // background paints (used to grab each biome's battle backdrop for the map).
    if (window.tbh && window.tbh.bgOnly) {
      this.bgOnly = true;
      const hide = (u) => {
        if (!u) return;
        u.sprite.setVisible(false);
        u.outline.forEach((s) => s.setVisible(false));
        u.shadow.setVisible(false);
        const b = u.bars;
        [b.hpBg, b.hpFill, b.cdBg, b.cdFill].forEach((r) => r.setVisible(false));
      };
      hide(this.player);
      this.enemies.forEach(hide);
      this.allies.forEach(hide);
      this.stageText.setVisible(false);
      this.statusText.setVisible(false);
      this.bannerText.setVisible(false);
      this.clearText.setVisible(false);
    }

    this.draw();
    this.showBanner(this.stageBannerText()); // ハイフン無し・狭スペース
    // tell the DOM UI the scene is live (so a menu opened during load refreshes)
    window.dispatchEvent(new CustomEvent('tbh:ready'));
    // セーブ復元時はステージ途中から再開 (入場演出はスキップして乱戦へ)
    if (restored) { this.state = 'fighting'; this.phase = 'inRange'; }
    // オフライン放置精算 (セーブがあった場合のみ。閉じてた時間ぶんの報酬を一括付与)
    if (restored && window.Save && window.Save.lastSavedAt) {
      const report = this.settleOffline(window.Save.lastSavedAt());
      if (report) {
        if (window.Offline && window.Offline.show) window.Offline.show(report); // 精算画面
        if (window.Save.save) window.Save.save(false); // 終了時刻を今に更新→二重精算防止
      }
    }
    // 自動保存を開始 (一定間隔 + 終了時)
    if (window.Save && window.Save.start) window.Save.start(this);
  }

  // オフライン経過時間ぶんの報酬を精算して付与する。報酬があれば report を、無ければ null を返す。
  // 経過 = 最後の保存時刻〜現在。負/異常値は0扱い、上限 OFFLINE.capHours でクランプ。
  settleOffline(savedAt) {
    if (!savedAt) return null;
    const cap = OFFLINE.capHours * 3600 * 1000;
    let ms = Date.now() - savedAt;
    if (!(ms > 0)) ms = 0; // 時計巻き戻し等は0扱い
    const capped = ms > cap;
    ms = Math.min(ms, cap);
    if (ms < OFFLINE.minSeconds * 1000) return null; // 誤差レベルは精算しない
    const mins = ms / 60000;
    const bi = this.mapIndex;
    const xpRate = OFFLINE.xpBase * (1 + bi * OFFLINE.xpBiomeStep);
    const shardRate = OFFLINE.shardBase * (1 + bi * OFFLINE.shardBiomeStep);
    const xpGain = Math.max(0, Math.round(mins * xpRate));
    const shardGain = Math.max(0, Math.round(mins * shardRate));

    // 経験値: 編成中の仲間とメインキャラへ (既存の経験値システムに流す)
    if (xpGain > 0 && window.Collection && window.Collection.awardDeployedExp) {
      for (const uid of window.Collection.awardDeployedExp(xpGain)) this.refreshAllyLevel(uid);
    }
    if (xpGain > 0) this.gainXp(xpGain);

    // 欠片: 今いる地域に出現する敵の種類へ分配 (簡易: 均等＋余りを先頭へ)
    if (shardGain > 0 && window.Collection && window.Collection.addShards) {
      const pool = Array.from(new Set((ENEMY_POOLS[bi] || []).concat(UNIVERSAL)));
      if (pool.length) {
        const per = Math.floor(shardGain / pool.length);
        let rem = shardGain - per * pool.length;
        for (const id of pool) {
          const n = per + (rem-- > 0 ? 1 : 0);
          if (n > 0) window.Collection.addShards(id, n);
        }
      }
    }

    // 装備: 控えめに数個だけ (大量生成を避ける)
    let equipCount = 0;
    if (window.Equipment && window.Equipment.makeItem && window.Equipment.add) {
      equipCount = Math.min(OFFLINE.equipMax, Math.floor((mins / 60) * OFFLINE.equipPerHour));
      for (let i = 0; i < equipCount; i++) window.Equipment.add(window.Equipment.makeItem({}));
    }

    // 進行: 撃破カウンタを加算 (座標は進めない)
    this.defeated += Math.round(mins * OFFLINE.defeatedPerMin);

    const totalMin = Math.floor(mins);
    return {
      hours: Math.floor(totalMin / 60),
      mins: totalMin % 60,
      capped,
      capHours: OFFLINE.capHours,
      xp: xpGain,
      shards: shardGain,
      equip: equipCount,
    };
  }

  // セーブ用の進行データ (可変の進行のみ。種族マスター等の固定データは含めない)。
  dumpProgress() {
    return {
      stage: this.stage,
      difficulty: this.difficulty, // 難易度ループ段階(0=ノーマル/1=ハード/2=ヘル)
      maxStageReached: this.maxStageReached,
      level: this.level,
      xp: this.xp,
      defeated: this.defeated,
      stageKills: this.stageKills,
      worldX: this.player ? this.player.worldX : 0,
      playerPassives: (this.playerPassives || []).slice(), // メインキャラのパッシブ4枠 (仲間は Collection 側)
    };
  }

  // --- loop (farm the same stage) — toggled by the band button ---
  setLoop(on) {
    this.loopStage = !!on;
  }
  getLoop() {
    return !!this.loopStage;
  }

  // --- debug command (Ctrl+Shift+D / TBHGame.toggleDebug()) ---
  // invincible player + enemies die in 3 player hits + all stages unlocked
  toggleDebug(on) {
    this.debugMode = on == null ? !this.debugMode : !!on;
    if (this.debugMode) {
      this.maxStageReached = STAGE.total; // unlock every stage
      this.player.hp = this.player.maxHp;
      window.dispatchEvent(new CustomEvent('tbh:ready')); // refresh stage-select
      this.showBanner('DEBUG ON  無敵 / 3HIT / 全開放');
    } else {
      this.showBanner('DEBUG OFF');
    }
    return this.debugMode;
  }

  // debug: 全仲間の欠片を n 個 (既定10) ずつ付与。遭遇済みにもなるので図鑑に並ぶ。
  debugGrantShards(n) {
    if (!window.Collection || !window.Collection.debugGrantAllShards) return 0;
    const amt = window.Collection.debugGrantAllShards(n == null ? 10 : n);
    this.showBanner('DEBUG  全仲間の欠片 +' + amt);
    return amt;
  }

  // debug: パッシブを付与/解除して動作確認する (正規入手は STEP8-b)。
  //   who  : 'player' | 仲間の uid | 編成インデックス(0..)
  //   slot : 0..3 (枠)
  //   family: 'power'|'guard'|'vigor'|'swift'|'crit'|'erode'|'grace'|'greed' (null で外す)
  //   tier : 1 | 2
  // 例) TBHGame.debugSetPassive('player', 0, 'power', 2)  / TBHGame.debugSetPassive(0, 1, 'vigor', 2)
  debugSetPassive(who, slot, family, tier) {
    slot = slot || 0;
    const label = (family && window.Collection && window.Collection.PASSIVE_DEFS && window.Collection.PASSIVE_DEFS[family])
      ? window.Collection.PASSIVE_DEFS[family].name + (tier || 1) : '空';
    if (who === 'player') {
      if (!this.playerPassives) this.playerPassives = [null, null, null, null];
      this.playerPassives[slot] = family ? { family, tier: tier || 1 } : null;
      this.applyPlayerStats(false);
      this.showBanner('DEBUG  主人公 枠' + (slot + 1) + '=' + label);
      return true;
    }
    let uid = who;
    if (typeof who === 'number') { const a = this.allies && this.allies[who]; uid = a && a.uid; }
    if (!uid || !family || !window.Collection || !window.Collection.grantPassive) return false;
    const ok = window.Collection.grantPassive(uid, family, tier || 1); // プールへ追加 (emit→syncParty で再計算)
    if (ok) this.showBanner('DEBUG  仲間にパッシブ追加 ' + label);
    return ok;
  }

  // --- player stats API (called from the DOM menu) ---
  // 仲間のダウン(復活待ち)状態を DOM メニューへ公開する。復活中は編成から外せない。
  allyDownRemain(uid) {
    const a = this.allies && this.allies.find((x) => x.uid === uid);
    return a && a.downTimer > 0 ? Math.ceil(a.downTimer) : 0;
  }
  isAllyDown(uid) { return this.allyDownRemain(uid) > 0; }
  // 復活中の仲間uidと残り秒の署名 (変化したらメニュー側が再描画してカウントを更新)
  partyDownInfo() {
    if (!this.allies) return '';
    return this.allies.filter((a) => a.downTimer > 0).map((a) => a.uid + ':' + Math.ceil(a.downTimer)).join(',');
  }

  getPlayerStats() {
    const p = this.player;
    return {
      level: this.level,
      hp: Math.max(0, Math.ceil(p.hp)),
      maxHp: p.maxHp,
      atk: p.atk, // 物理攻撃力
      def: p.def, // 物理防御力
      magic: p.magic, // 魔法攻撃力
      magicRes: p.magicRes, // 魔法耐性
      critRate: p.critRate, // クリ率(%)
      critDmg: p.critDmg, // クリ倍率(%)
      atkSpd: p.interval ? +(1 / p.interval).toFixed(2) : 0, // 攻撃頻度(回/秒) = 1/間隔
      xp: this.xp,
      xpToNext: this.xpToNext(),
    };
  }

  // --- stage select API (called from the DOM UI) ---
  getStageInfo() {
    return {
      total: STAGE.total,
      perMap: STAGE.perMap,
      mapStageCounts: MAP_STAGE_COUNTS.slice(), // 背景ごとの可変ステージ数(UIのノード配置・エリア進捗に使用)
      current: this.stage,
      maxReached: this.maxStageReached,
      mapNames: MAPS.map((m) => m.name),
      difficulty: this.difficulty || 0, // 難易度ループ段階(0=ノーマル)
      difficultyName: DIFFICULTY_NAMES[this.difficulty || 0] || '', // 表示名(ノーマル/ハード/ヘル)
    };
  }

  // Jump to a (reached) stage: switch map if needed, reset the stage from start.
  // Player level/collection are kept (meta progression).
  goToStage(n) {
    n = Math.max(1, Math.min(this.maxStageReached, Math.floor(n)));
    this.stage = n;
    this.stageKills = 0;
    const newMap = mapIndexForStage(n);
    if (newMap !== this.mapIndex) {
      this.mapIndex = newMap;
      this.buildBackground(newMap);
    }
    this.player.hp = this.player.maxHp;
    this.player.cooldown = this.player.interval;
    this.player.cooldownMax = this.player.interval;
    this.player.vx = 0;
    this.player.hopTime = 0;
    this.player.worldX = MOVE.PLAYER_START_X;
    this.timer = 0;
    this.cameraX = this.player.worldX - CAM.START_BEHIND;
    this.statusText.setVisible(false);
    this.beginAdvance(); // spawns the first wave (clears any leftover foes)
    this.repositionParty();
    this.state = 'entering'; // ...then walk in from the left
    this.showBanner(this.stageBannerText()); // ハイフン無し・狭スペース
  }

  // (Re)build the background for a map. Static maps (meadow) use tiled parallax
  // layers; animated maps (volcano/beach) composite all layers + the live
  // lava/ocean into a single CanvasTexture each frame. Destroys old objects.
  buildBackground(idx) {
    if (this.bgObjects) for (const o of this.bgObjects) o.destroy();
    this.bgObjects = [];
    this.bgLayers = [];
    if (this.animTexKey) {
      this.textures.remove(this.animTexKey);
      this.animTexKey = null;
    }
    this.animCompose = null;
    this.animCanvas = null;
    this.animMap2 = null;
    const map = MAPS[idx];
    this.currentMap = map;

    if (map.animated2) {
      // self-contained map_2 biome: the sandboxed factory draws straight into
      // the CanvasTexture's canvas; we just feed it camera + time and display it.
      const key = 'anim2_' + map.animated2;
      const cv = this.textures.createCanvas(key, Scenery.W, Scenery.H);
      this.animTexKey = key;
      this.animCanvas = cv;
      this.animMap2 = Maps2.create(map.animated2, cv.canvas);
      const dispW = Scenery.W * map.scale;
      const copies = Math.ceil(VIEW_W / dispW) + 1;
      for (let i = 0; i < copies; i++) {
        const img = this.add
          .image(i * dispW, -map.cropTop * map.scale, key)
          .setOrigin(0, 0)
          .setScale(map.scale)
          .setDepth(-30);
        this.bgObjects.push(img);
      }
    } else if (map.animated) {
      // gather the static layer PNGs as source images for the compositor
      const imgs = {};
      for (const layer of map.layers) imgs[layer.role] = this.textures.get(layer.key).getSourceImage();
      this.animCompose = map.animated === 'volcano' ? Scenery.makeVolcano(imgs) : Scenery.makeBeach(imgs);
      const key = 'anim_' + map.animated;
      const cv = this.textures.createCanvas(key, Scenery.W, Scenery.H);
      this.animTexKey = key;
      this.animCanvas = cv;
      // The 256-wide canvas wraps seamlessly; lay enough scaled copies side by
      // side to cover the band. Images (unlike TileSprite) reflect the canvas's
      // per-frame refresh. Shift up so source row cropTop sits at the band top.
      const dispW = Scenery.W * map.scale;
      const copies = Math.ceil(VIEW_W / dispW) + 1;
      for (let i = 0; i < copies; i++) {
        const img = this.add
          .image(i * dispW, -map.cropTop * map.scale, key)
          .setOrigin(0, 0)
          .setScale(map.scale)
          .setDepth(-30);
        this.bgObjects.push(img);
      }
    } else {
      for (const layer of map.layers) {
        const ts = this.add
          .tileSprite(0, 0, VIEW_W, VIEW_H, layer.key)
          .setOrigin(0, 0)
          .setDepth(layer.depth);
        ts.setTileScale(map.scale);
        ts.tilePositionY = map.cropTop;
        ts.spd = layer.spd;
        this.bgLayers.push(ts);
        this.bgObjects.push(ts);
      }
    }
  }

  showBanner(text) {
    this.bannerText.setText(text).setAlpha(1).setVisible(true);
    this.tweens.add({
      targets: this.bannerText,
      alpha: 0,
      duration: 1500,
      ease: 'Quad.In',
      onComplete: () => this.bannerText.setVisible(false),
    });
  }

  // Register every character's animations (each from its own sheet/texture).
  // Frame range is clamped to the sheet so a wrong guess can't reference a
  // non-existent frame.
  buildAnims() {
    for (const cfg of Object.values(SPRITES)) {
      if (cfg.recolorOf) continue; // 色違いは元スプライトのanimsを共有
      for (const [name, a] of Object.entries(cfg.anims)) {
        const texKey = cfg.key + '_' + name + '_tex';
        const animKey = cfg.key + '_' + name;
        if (this.anims.exists(animKey)) continue;
        const tex = this.textures.get(texKey);
        const last = tex && tex.frameTotal > 1 ? tex.frameTotal - 2 : a.end; // -2: drop __BASE
        const start = Phaser.Math.Clamp(a.start, 0, Math.max(0, last));
        const end = Phaser.Math.Clamp(a.end, start, Math.max(0, last));
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(texKey, { start, end }),
          frameRate: a.fps,
          repeat: a.loop === false ? 0 : -1, // one-shot for damage/down
        });
      }
    }
  }

  makeUnit({ worldX, speed, stats, sprite: cfg, facing, attackRange, individual, scaleMul, depth }) {
    const d = depth == null ? DEPTH.enemy : depth;
    const scale = cfg.scale * (scaleMul || 1); // per-unit scale (e.g. メイ友 in 自宅)
    // Feet rest on the baseline; origin bottom-centre so the knockback hop and
    // ground alignment are simple. The art is mirrored to face its target.
    // outline: offset solid-tint silhouettes behind the sprite (every unit gets one)
    const outline = [];
    const ol = cfg.outline || DEFAULT_OUTLINE;
    {
      const t = ol.thickness || 2;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
      for (const [dx, dy] of dirs) {
        const s = this.add
          .sprite(0, SPRITE_BASELINE_Y, cfg.key + '_idle_tex')
          .setOrigin(0.5, 1)
          .setScale(scale)
          .setDepth(d + OUTLINE_DEPTH_OFFSET) // just behind this unit's sprite
          .setTintFill(ol.color)
          .setAlpha(ol.alpha == null ? 1 : ol.alpha);
        s.play(cfg.key + '_idle');
        s.ox = dx * t;
        s.oy = dy * t;
        outline.push(s);
      }
    }

    // soft ground shadow at the feet (drawn behind the unit, above the ground)
    const shadowW = UNIT_SIZE * scale * SHADOW.widthFactor;
    const shadow = this.add
      .ellipse(0, SPRITE_BASELINE_Y, shadowW, shadowW * SHADOW.heightRatio, SHADOW.color, SHADOW.alpha)
      .setDepth(-2);

    const sprite = this.add
      .sprite(0, SPRITE_BASELINE_Y, cfg.key + '_idle_tex')
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setDepth(d);
    sprite.play(cfg.key + '_idle');
    // 色違い: 色相シフト (WebGL postFX)。元スプライトを流用してhueだけ変える。
    if (cfg.hue && sprite.postFX && sprite.postFX.addColorMatrix) sprite.postFX.addColorMatrix().hue(cfg.hue);

    const unit = {
      outline,
      shadow,
      worldX,
      speed,
      facing,
      cfg,
      scale, // effective display scale (cfg.scale * scaleMul)
      element: 'neutral', // 属性(第2段)。敵=applySkill / 仲間=syncParty で種族から上書き。プレイヤーは neutral 固定
      uniqueSkill: null, // 固有技(必殺技)。敵=applySkill / 仲間=syncParty で種族から上書き。プレイヤーは create で既定を付与
      atk: stats.atk, // 物理攻撃力
      def: stats.def != null ? stats.def : 0, // 物理防御力
      magic: stats.magic != null ? stats.magic : stats.atk, // 魔法攻撃力 (未指定は atk 同等)
      magicRes: stats.magicRes != null ? stats.magicRes : 0, // 魔法耐性
      critRate: stats.critRate != null ? stats.critRate : 0, // クリ率(%)
      critDmg: stats.critDmg != null ? stats.critDmg : 150, // クリ倍率(%)
      maxHp: stats.maxHp,
      hp: stats.maxHp,
      interval: stats.cooldown, // base time between attacks (skillType cdMul applied later)
      baseInterval: stats.cooldown, // 素のクールタイム (cdMul の基準; 再計算で累積しない)
      cooldown: stats.cooldown, // time remaining until next attack
      cooldownMax: stats.cooldown, // current full length (grows with hit-stun)
      skill: DEFAULT_SKILL, // 固有技アーキタイプ (生成側で species の skillType を入れる)
      ranged: false, // orb など遠隔か
      setter: false, // field の設置型 (heal/slow) か
      noAttack: false, // 攻撃しない (noDirectAttack)
      lungeTime: 0, // 踏み込み演出の残り秒
      slowMul: 1, // 鈍足エリアによる速度倍率 (1=通常, <1=鈍足)。毎フレーム再計算
      ultCd: 0, // 大技の残りクールタイム (ult持ちのみ使用)
      ultCdMax: 0, // 大技CTの満タン値
      ultWindup: 0, // 大技の溜め残り秒 (>0=溜め中。通常攻撃を止める)
      kbMul: 1, // 被ノックバック倍率 (重い=小, 軽い=大)。種族で差別化
      kbPower: 1, // 与ノックバック倍率 (重いキャラほど飛ばす)。種族で差別化
      erodeMul: stats.erodeMul != null ? stats.erodeMul : 1, // パッシブ蝕み: 状態異常 強度/持続
      graceMul: stats.graceMul != null ? stats.graceMul : 1, // パッシブ慈雨: 回復・支援量
      greedMul: stats.greedMul != null ? stats.greedMul : 1, // パッシブ強欲: ドロップ/欠片 (暫定)
      t3: stats.tier3 || {}, // ★3条件効果フラグ {power,guard,vigor,...}
      t4: stats.tier4 || {}, // ★4場効果フラグ {grace,guard,swift,greed,...}
      combo: 0, comboTimer: 0, // フルパワー★3: 連続ヒット数とリセット用タイマー
      swiftTimer: 0, swiftBurst: 0, // はやあし★3: バースト周期/残り時間
      hasteMul: 1, // はやあし★3バースト中の攻撃CT加速 (1=通常。毎フレーム再計算)
      moveBurstMul: 1, // はやあし★3バースト中の移動加速 (1=通常)
      auraGfx: {}, // ★4オーラの表示(family→ellipse)。装着キャラに追従して常時展開
      auraDefMul: 1, auraHaste: 1, auraMoveMul: 1, // ★4フィールドの被影響(毎フレーム再計算)
      shockTimer: 0, // フルパワー★4 衝撃波の内部CT
      barrierTimer: 0, barrierCd: 0, // タフ★4 自動バリアの残り/再使用CT
      vulnerableTimer: 0, vulnerableMul: 1, // 固有技(技-2): 一時的な被ダメ乗算(残り秒/倍率)。>1=無防備 / <1=防御バフ。barrierTimerとは別枠
      lungeMul: 1, // 踏み込み量の倍率 (種族で差別化)
      moveVel: 0, // 現在の接近速度 (加速して詰めるためのイージング用)
      vx: 0, // knockback velocity (world units/sec), decays via friction
      hopTime: 0, // remaining seconds of the visual hop arc
      loop: 'idle', // which animation is currently playing
      hurtTime: 0, // remaining seconds of the squash hit reaction (0 = none)
      hurtDir: 0, // recoil direction of the current reaction
      damageTime: 0, // remaining seconds of the damage animation (units that have one)
      statuses: {}, // 状態異常/デバフの汎用器 (第3段-B2)。key→{remaining,mag}。tickStatuses で減衰・削除 (効果はB3)
      attackTime: 0, // remaining seconds of the current attack motion (player)
      attackAnim: null, // which of the two attack sheets is playing this swing
      attackDurationMs: 0, // playback length of that swing (matched to attack pace)
      attackRange: attackRange == null ? MOVE.ATTACK_RANGE : attackRange, // melee reach
      individual: individual || null, // 入手個体 ref (allies only; player/enemy = null)
      baseDepth: d, // 型バンドの基準depth(敵10/味方20/Player30/ボス56)。drawUnitで位置順に微加算する
      sprite,
    };
    unit.bars = this.makeBars(cfg.headHeight * scale, d);
    return unit;
  }

  // small, pixel-styled HP + cooldown gauges above the head. Each track carries a
  // 1px dark frame (chunky/dotted look) and the fill sits inside that frame, so
  // they read clearly even when lots of characters bunch up.
  makeBars(headHeightPx, depth) {
    const w = Math.round(UNIT_SIZE * 0.6); // smaller than before (was UNIT_SIZE+10)
    const fw = w - 2; // inner fill width (inset by the 1px frame)
    const hpH = 4;
    const cdH = 2;
    const frame = 0x0d1a16;
    // 通常は頭の少し上。ただし大型キャラ(ヒュドラ等)は頭が帯の上にはみ出すため、バーが画面外
    // に行かないよう上端でクランプして帯内に収める。
    const hpY = Math.max(BAR_TOP_MARGIN, SPRITE_BASELINE_Y - headHeightPx - 6);
    const cdY = hpY + 5;
    const d = depth + BAR_DEPTH_OFFSET;
    const track = (y, h, fill) =>
      this.add.rectangle(0, y, w, h, fill).setOrigin(0.5).setDepth(d).setStrokeStyle(1, frame);
    const bar = (y, fill) =>
      this.add.rectangle(0, y, fw, hpH, fill).setOrigin(0, 0.5).setDepth(d + 0.01);
    return {
      w,
      fw,
      hpBg: track(hpY, hpH, 0x2a2a2a),
      hpFill: bar(hpY, 0x4be08c),
      cdBg: track(cdY, cdH, 0x1a2222),
      cdFill: this.add.rectangle(0, cdY, fw, cdH, 0x6fc7ff).setOrigin(0, 0.5).setDepth(d + 0.01),
      hpY,
      cdY,
    };
  }

  // world X -> screen X using the current camera position
  worldToScreenX(worldX) {
    return worldX - this.cameraX + VIEW_W / 2;
  }

  // --- party (STEP 5) ---------------------------------------------------------
  // every ally-side combat actor (the player leads, allies trail). Both run
  // through the SAME attack/knockback/reaction code, so growing the party later
  // "just works".
  actors() {
    return this.allies && this.allies.length ? [this.player].concat(this.allies) : [this.player];
  }

  // combat stats for a deployed individual = Collection.statsOf
  // (ROLE_TEMPLATE × rarity × level × IV ＋ パッシブ/合体上乗せ)。species の base:{} は不使用。
  allyStatsFor(ind) {
    const s = window.Collection.statsOf(ind); // ロール別テンプレ由来の9種
    return {
      maxHp: s.hp,
      atk: s.atk,
      def: s.def,
      magic: s.magic,
      magicRes: s.magicRes,
      critRate: s.critRate,
      critDmg: s.critDmg,
      // パッシブ由来のメカニクス係数 (1=効果なし)。回復/状態異常エリア等で参照。
      erodeMul: s.erodeMul != null ? s.erodeMul : 1,
      graceMul: s.graceMul != null ? s.graceMul : 1,
      greedMul: s.greedMul != null ? s.greedMul : 1,
      tier3: s.tier3 || {}, // ★3条件効果フラグ
      tier4: s.tier4 || {}, // ★4場効果フラグ
      // 攻撃頻度(atkSpd)を攻撃クールタイムに変換。速いほど短い間隔。
      cooldown: Phaser.Math.Clamp(1.4 - s.atkSpd * 0.04, 0.4, 1.6),
    };
  }

  // Reconcile the live ally units with the deployed individuals (編成, max
  // PARTY_MAX, 若い順). One ally per deployed individual (uid).
  syncParty() {
    if (!window.Collection || !this.player) return;
    const list = window.Collection.partyUids(); // individual uids, 若い順
    const want = new Set(list);
    for (let k = this.allies.length - 1; k >= 0; k--) {
      const a = this.allies[k];
      const indNow = window.Collection.indByUid(a.uid);
      // 編成外になった/合体で種族が変わった(進化した)個体は破棄して作り直す(新スプライト/role/skill)
      if (!want.has(a.uid) || (indNow && a.speciesId !== indNow.speciesId)) {
        this.destroyUnit(a);
        this.allies.splice(k, 1);
      }
    }
    const have = new Set(this.allies.map((a) => a.uid));
    for (const uid of list) {
      if (have.has(uid)) continue;
      const ind = window.Collection.indByUid(uid);
      if (!ind) continue;
      const sp = window.Collection.speciesById(ind.speciesId);
      const cfg = (sp && SPRITES[sp.sprite]) || SPRITES.accmarl;
      const ally = this.makeUnit({
        worldX: this.player.worldX - FORMATION.gap * (this.allies.length + 1),
        speed: MOVE.PLAYER_SPEED,
        stats: this.allyStatsFor(ind),
        sprite: cfg,
        facing: +1, // allies face the enemy (+X), opposite the foe
        depth: DEPTH.ally, // behind the player, in front of the foes
      });
      ally.uid = uid;
      ally.speciesId = ind.speciesId;
      // ロール順の前後配置(段)＋ skillType による攻撃挙動を割り当てる。
      const role = (sp && sp.role) || 'physical';
      ally.role = role;
      ally.element = (sp && sp.element) || 'neutral'; // 属性(第2段)。未設定種は neutral
      ally.hitFx = (sp && HIT_BY_FAMILY[sp.family]) || HIT_DEFAULT; // 近接ヒットをファミリーで割り当て
      ally.uniqueSkill = (sp && sp.uniqueSkill) || null; // 固有技(必殺技)。技データは全味方が持つ(器)。skillType据え置きの別枠
      ally.canUlt = !!(sp && (sp.rarity || 1) >= ULT_ALLY_MIN_RARITY); // 発動は上位レア(≥4)のみ=最上位キャラだけ広範囲大技。下位は通常攻撃
      ally.tier = sp && sp.noDirectAttack ? 5 : (ROLE_TIER[role] != null ? ROLE_TIER[role] : PLAYER_TIER);
      ally.skill = (sp && sp.skillType) || DEFAULT_SKILL;
      ally.ranged = ally.skill === 'orb'; // orb=後衛遠隔。後方の持ち場から撃つ
      // field(設置): support→回復 / ailment→鈍足。それ以外のroleの field は暫定近接(setter=false)
      ally.fieldKind = ally.skill === 'field' ? (role === 'support' ? 'heal' : role === 'ailment' ? 'slow' : null) : null;
      ally.setter = !!ally.fieldKind; // 設置型は前に出ず持ち場でエリアを置く
      ally.noAttack = !!(sp && sp.noDirectAttack); // 金銀メイ友は直接攻撃しない(設置=回復は行う)
      ally.num = ind.num; // 取得順 (同段内の並び安定用)
      this.allies.push(ally);
    }
    // 段順に並べる(前=敵に近い段が先頭)。同段は取得順(num)で安定化。
    this.allies.sort((a, b) => a.tier - b.tier || a.num - b.num);
    // 同じ段の中での通し番号 → 後方位置/近接reachを少しずつずらして重なりを防ぐ。
    // 攻撃間隔(interval)も skillType の cdMul を反映 (flurry は速い等)。
    const seen = {};
    for (const a of this.allies) {
      // 既存仲間の戦闘ステを最新の個体(レベル/パッシブ)から再計算。全回復はせず上限のみクランプ
      // (パッシブ付与/変更が即反映される。emit経由で本関数が呼ばれる)。
      const indNow = window.Collection.indByUid(a.uid);
      if (indNow) {
        const ns = this.allyStatsFor(indNow);
        a.maxHp = ns.maxHp; a.atk = ns.atk; a.def = ns.def; a.magic = ns.magic; a.magicRes = ns.magicRes;
        a.critRate = ns.critRate; a.critDmg = ns.critDmg;
        a.erodeMul = ns.erodeMul; a.graceMul = ns.graceMul; a.greedMul = ns.greedMul;
        a.t3 = ns.tier3 || {};
        a.t4 = ns.tier4 || {};
        a.baseInterval = ns.cooldown; // 俊敏パッシブで攻撃間隔が縮む
        if (a.hp > a.maxHp) a.hp = a.maxHp;
      }
      a.tierIndex = seen[a.tier] = (seen[a.tier] == null ? 0 : seen[a.tier] + 1);
      const sk = SKILLS[a.skill] || SKILLS[DEFAULT_SKILL];
      a.attackRange = a.ranged
        ? sk.range // 遠隔は長射程 (後方から前方の敵に届く)
        : (sk.range || MOVE.ATTACK_RANGE) + FORMATION.sameTierGap * a.tierIndex; // 近接は同段ぶん前後差
      a.interval = a.baseInterval * sk.cdMul;
      a.cooldown = Math.min(a.cooldown, a.interval);
      a.cooldownMax = a.interval;
      // 固有技ゲージ(ult機構を流用): uniqueSkill を持てば初期化。CT倍率は技定義(なければ ULT.cdMul)。
      if (a.uniqueSkill) { a.ultCdMax = a.baseInterval * (a.uniqueSkill.cdMul || ULT.cdMul); if (!a.ultCd) a.ultCd = a.ultCdMax; }
      // 移動速度を種族の重さ＋個体値(spd)で差別化 (同種でも個体ごとに微妙に違う)
      const sp2 = window.Collection.speciesById(a.speciesId);
      const ind = window.Collection.indByUid(a.uid);
      this.applyMoveProfile(a, sp2, MOVE.PLAYER_SPEED, ind && ind.ivs ? ind.ivs.spd : null);
    }
  }

  // caster(magic/support)時の前線ドライバ = tier昇順ソート済み this.allies の先頭の
  // 「生存・攻撃可能・近接(=敵に詰める)」仲間。居なければ null (=前線消失。器-2bで対応)。
  frontLineAlly() {
    return this.allies.find((a) => !(a.downTimer > 0) && !a.noAttack && !a.ranged && !a.setter) || null;
  }

  // 隊列アンカー: 通常はプレイヤー(PLAYER_TIER基準)、caster時は前線仲間(その tier基準)へ一本化。
  // stepBattle 冒頭で毎フレーム this._anchorX/_anchorTier を確定。近接時は player.worldX で従来と不変。
  anchorX() { return this._anchorX != null ? this._anchorX : this.player.worldX; }
  anchorTier() { return this._anchorTier != null ? this._anchorTier : PLAYER_TIER; }

  // カメラ/敵湧きの基準X。後方キャスト(magic/support)で前線仲間が居る戦闘中のみ「前線」を基準に
  // し、戦線を画面中央へ寄せる(= 近接仲間が敵に届く距離で戦えるよう、視点と湧きを前線側へ)。
  // 近接時・前線消失時・入退場中は player.worldX と一致(=従来挙動・回帰なし)。
  viewAnchorX() {
    return this.state === 'fighting' && this._casterFront ? this.anchorX() : this.player.worldX;
  }

  // 隊列位置: アンカーの後方、段が深いほど離れる。戦闘中も毎フレームここへ寄せて隊列を保つ。
  allyHoldX(ally) {
    return (
      this.anchorX() -
      FORMATION.tierGap * (ally.tier - this.anchorTier()) -
      FORMATION.sameTierGap * (ally.tierIndex || 0)
    );
  }

  // caster時のプレイヤー後方追従: 前線仲間 − rearOffset へバネで寄る。片方向従属で発振を防ぐ
  // (前線仲間は anchorX を"読むだけ"で追従させない)。前線が無ければ何もしない(=フォールバックへ委譲)。
  holdPlayerRear(dt) {
    const p = this.player;
    if (!this._casterFront || this.isRecoiling(p)) return;
    const targetX = this.anchorX() - SPECIAL_POS.rearOffset;
    const d = targetX - p.worldX;
    if (Math.abs(d) <= SPECIAL_POS.rearSlack) { p.moveVel = 0; return; }
    // 目標へ寄せる量を上限速度でクランプ。微修正はバネでふわっと、ステージ入場/復帰などの大ジャンプは
    // スナップ(一気移動)も高速スライドもせず一定速で滑らかに戻す(=がくん防止)。
    const spring = d * (1 - Math.exp(-SPECIAL_POS.rearFollow * dt));
    const cap = SPECIAL_POS.glideSpeed * dt;
    p.worldX += Phaser.Math.Clamp(spring, -cap, cap);
    p.moveVel = 0;
  }

  // 器-2b フォールバック: 前線仲間が居ないとき、プレイヤーを暫定ドライバ化して敵へ詰める
  // (melee詰めの移動部を流用・攻撃はしない=キャストは呼び元の分岐が継続)。前進源を回復し停滞を防ぐ。
  drivePlayerForward(dt) {
    const p = this.player;
    // 前線の入替/遷移フレームは無理に詰めない(加速だけ消して次フレームから通常加速。高速移動を防ぐ)。
    if (this._anchorTeleport) { p.moveVel = 0; return; }
    const t = p.target;
    if (!t || this.enemies.indexOf(t) < 0) { p.moveVel = 0; return; }
    const gap = t.worldX - p.worldX;
    if (Math.abs(gap) <= p.attackRange || this.isRecoiling(p)) { if (Math.abs(gap) <= p.attackRange) p.moveVel = 0; return; }
    p.moveVel = Math.min(p.speed, Math.max(p.moveVel || 0, p.speed * MOVE.startFrac) + MOVE.accel * dt);
    let step = Math.sign(gap) * Math.min(p.moveVel * dt * (p.slowMul || 1) * (p.moveBurstMul || 1) * (p.auraMoveMul || 1), Math.abs(gap) - p.attackRange);
    if (step > 0 && this.hasEnemyBehind()) step = 0; // 後方に敵が居る間は前進しない (プレイヤー既存挙動を踏襲)
    p.worldX += step;
  }

  // caster時のプレイヤー位置ディスパッチ: 前線あり→後方従属(2a) / 前線なし→暫定ドライバ(2b)。
  positionCasterPlayer(dt) {
    if (this._casterFront) this.holdPlayerRear(dt);
    else this.drivePlayerForward(dt);
  }

  // 攻撃に参加するユニット(プレイヤー + 近接段の仲間)。ターゲット割り当てに使う。
  attackers() {
    // ダウン中(復活待ち)の仲間は攻撃せず、敵のターゲットにもならない
    return [this.player].concat(this.allies.filter((a) => !a.noAttack && !(a.downTimer > 0)));
  }

  // 待機中の仲間を隊列位置へゆるく寄せる。ただし:
  //  - プレイヤーや自分がノックバック中は寄せない (主人公の被弾に合わせて下がらない)
  //  - 許容ズレ(slack)内は動かさない (厳密に揃えず独立して動いて見せる)
  //  - サポート(設置型)は slack を大きく・follow を鈍くして、前線の小刻みなアンカー移動に
  //    連動せず後方でどっしり構える (隊列が大きく動いた時だけついてくる)
  holdFormation(h, dt) {
    if (this.isRecoiling(h) || this.isRecoiling(this.player)) return;
    const slack = h.setter ? FORMATION.supportSlack : FORMATION.holdSlack;
    const follow = h.setter ? FORMATION.supportFollow : FORMATION.follow;
    const d = this.allyHoldX(h) - h.worldX;
    if (Math.abs(d) <= slack) return;
    h.worldX += d * (1 - Math.exp(-follow * dt));
  }

  // snap the whole column back behind the player (used on stage start/reset)
  repositionParty() {
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i];
      a.worldX = this.player.worldX - FORMATION.gap * (i + 1);
      a.vx = 0;
      a.hopTime = 0;
      a.hp = a.maxHp;
      a.cooldown = a.interval;
      a.cooldownMax = a.interval;
      // ステージ開始/リセット時はダウン状態を解除して全快で並ぶ
      if (a.downTimer > 0) this.restoreFromWipe(a);
    }
  }

  // --- group battle (集団戦) ---------------------------------------------------
  // While TRAVELLING (entering/advancing) allies march in a column behind the
  // player; during the brawl they break off and chase their own targets
  // (stepBattle moves them), so this only runs out of combat.
  // Capped spring: allies follow tightly during travel (small error -> small move,
  //列が広がらない) but the velocity is capped, so a big reposition when a fight
  // ends eases in smoothly instead of ギュンと整列する. Cap > advance speed so they
  // still keep up while marching (no trailing ally rushing to catch up).
  stepFormation(dt) {
    const cap = FORMATION.maxSpeed;
    for (let i = 0; i < this.allies.length; i++) {
      const ally = this.allies[i];
      if (this.isRecoiling(ally)) continue;
      const target = this.player.worldX - FORMATION.gap * (i + 1);
      const d = target - ally.worldX;
      let v = d * FORMATION.follow; // spring velocity (px/s)
      if (v > cap) v = cap;
      else if (v < -cap) v = -cap;
      ally.worldX += v * dt;
    }
  }

  nearestEnemyTo(u) {
    let best = null, bd = Infinity;
    for (const e of this.enemies) {
      const d = Math.abs(e.worldX - u.worldX);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // 後方 (プレイヤーより左) に生きた敵がいるか。前進を止めて取りこぼしを防ぐ判定。
  hasEnemyBehind() {
    for (const e of this.enemies) if (e.worldX < this.player.worldX - COMBAT.rearMargin) return true;
    return false;
  }

  // ターゲット選択ルール (集約)。今は「最も近い候補」。後で「最も弱い」等に差し替え
  // たいときはここだけ変えればよい。
  pickTarget(unit, candidates) {
    let best = null, bd = Infinity;
    for (const c of candidates) {
      const d = Math.abs(c.worldX - unit.worldX);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  // 毎フレーム「最も近い相手」を狙い直す。こうすると各ユニットは常に最寄りの相手の
  // 手前で止まり、より近い相手を素通りして相手の後ろに回り込むことが無くなる
  // (旧: ターゲット固定だと遠くの相手を追って近い相手をすり抜けていた)。攻撃側
  // (player + 近接段)だけが敵を狙い、敵も攻撃側だけを狙う(後列は安全)。
  assignTargets() {
    const heroes = this.attackers();
    for (const h of heroes) h.target = this.pickTarget(h, this.enemies);
    for (const e of this.enemies) e.target = this.pickTarget(e, heroes);
    for (const a of this.allies) if (a.noAttack) a.target = null; // noDirectAttack はターゲット無し
  }

  // 接敵時のすり抜け防止: 敵は常に近接陣の最前列より前(+X)に保つ。ノックバックや
  // 同時移動で相手の後ろに回り込んでも、毎フレームここで前へ押し戻す。
  separateUnits(dt) {
    let frontHeroX = -Infinity;
    for (const h of this.attackers()) if (h.worldX > frontHeroX) frontHeroX = h.worldX;
    if (frontHeroX === -Infinity) return;
    const minX = frontHeroX + COMBAT.bodyGap;
    // 上限速度で前へ寄せる(残差は次フレーム)。通常は数px以内で即収まり従来と同じ。前線基準が跳ねた
    // 時(味方復活で minX がジャンプ)だけワープを避け、敵を滑らかに押し戻す。dt欠落時は即時クランプ。
    const cap = dt ? COMBAT.separatePush * dt : Infinity;
    for (const e of this.enemies) if (e.worldX < minX) e.worldX = Math.min(minX, e.worldX + cap);
  }

  // 特殊ボーナス敵(金銀メイ友)の毎フレーム挙動: 後方の持ち場に留まり攻撃せず、討伐猶予を
  // 過ぎると逃走(走り去り)する。倒せれば onDefeated で報酬、逃げ切られれば報酬なしで消滅。
  stepBonusEnemy(e, dt) {
    if (e.fleeing) {
      // 逃走中: プレイヤーと反対(前方=右)へ全力で走り去り、画面外に出たら報酬なしで消す
      e.worldX += BONUS.fleeSpeed * dt;
      e.sprite.alpha = 0.6;
      for (const s of e.outline) s.alpha = 0.6;
      if (this.worldToScreenX(e.worldX) > VIEW_W + 80) this.removeEnemyNoReward(e);
      return;
    }
    // 後方陣取り: プレイヤーから rearOffset だけ前方の持ち場へゆっくり寄る(前線で殴り合わない)。
    // ただし攻撃側が pinDist 内まで詰めてきたら後退を止める(=ピン留め)。こうしないと holdSpeed で
    // 射程外へ逃げ続け、近接だけのパーティは一度も射程内に入れず猶予切れで取り逃がす(実測: 最小接近61px
    // で射程60の外・ヒット0)。詰め切るまでは陣取るので「前線を押し上げて詰める」挑戦は維持される。
    let pinned = false;
    for (const h of this.attackers()) { if (Math.abs(h.worldX - e.worldX) <= BONUS.pinDist) { pinned = true; break; } }
    if (!pinned) {
      const holdX = this.player.worldX + BONUS.rearOffset;
      const d = holdX - e.worldX;
      if (Math.abs(d) > 2) e.worldX += Math.sign(d) * Math.min(BONUS.holdSpeed * dt, Math.abs(d));
    }
    // 討伐猶予のカウントダウン。残りわずかで点滅(逃走予兆)、0で逃走開始。
    e.fleeTimer -= dt;
    if (e.fleeTimer <= BONUS.warn) {
      const on = Math.sin(e.fleeTimer * BONUS.blinkHz * Math.PI * 2) > 0;
      const a = on ? 1 : 0.3;
      e.sprite.alpha = a;
      for (const s of e.outline) s.alpha = a;
    }
    if (e.fleeTimer <= 0) { e.fleeing = true; e.facing = 1; } // 走り去り開始(右を向く)
  }

  // 逃げ切られた特殊ボーナス敵を報酬なしで除去 (撃破ではないので defeated/kills に数えない)。
  removeEnemyNoReward(e) {
    const i = this.enemies.indexOf(e);
    if (i < 0) return;
    // ウェーブ: 逃走/非撃破の除去は「湧かせた数」から差し引く。こうしないと waveKills が count に届かず
    // (逃げた1体ぶん不足で)次の波/ボスが永久に湧かず棒立ちになる。撃破ではないので waveKills は増やさない。
    if (!e.isBoss && this.waveSpawned > 0) this.waveSpawned -= 1;
    this.destroyUnit(e);
    this.enemies.splice(i, 1);
  }

  // 汎用の頭上ポップ (ボーナス敵の経験値ボーナス/格上ドロップ告知などに使う)。
  spawnBonusPopup(x, y, text, color) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '13px', color: color || '#ffd24b', fontStyle: 'bold', stroke: '#0d2229', strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(48);
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 1100, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // 装備ドロップの告知ポップ: レアリティ色で「装備入手: 〇〇」を表示。少し跳ねて消える。
  spawnEquipPopup(x, y, item) {
    const col = (window.Equipment && window.Equipment.RARITY_COLOR[item.rarity]) || '#ffffff';
    const t = this.add
      .text(x, y, '装備入手: ' + item.name, {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '12px', color: col, fontStyle: 'bold', stroke: '#0d2229', strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(48)
      .setScale(0.7);
    this.tweens.add({ targets: t, scaleX: 1, scaleY: 1, duration: 160, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, delay: 700, duration: 700, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // 装備ドロップの中身を「アイコングラフィック＋レア枠」で見せる: レア色の光＋レア枠＋アイコンが
  // ポンっと出て少し浮いてから上へ消える。アイコン未読込ならテキストにフォールバック。
  spawnEquipIcon(x, y, item) {
    const key = 'eqicon_' + item.icon;
    if (!this.textures.exists(key)) { this.spawnEquipPopup(x, y, item); return; }
    const col = (window.Equipment && window.Equipment.RARITY_COLOR[item.rarity]) || '#ffffff';
    const colInt = parseInt(col.slice(1), 16);
    const topY = y - 20;
    // レア色の光(後ろで一度だけ弾ける)
    const glow = this.add.sprite(x, topY, 'tfx_spark').setDepth(46).setScale(0.6).setTint(colInt).setAlpha(0.85);
    this.tweens.add({ targets: glow, scale: 3.4, alpha: 0, angle: 60, duration: 520, ease: 'Quad.Out', onComplete: () => glow.destroy() });
    // 下地プレート(レア色の暗色)→レア枠(96px)→アイコン(64px) を重ねて、ポップ→浮上→上へ消える。
    // 枠の中央が透過なので下地を敷いて埋める。全レイヤーは連動して動く。
    const dk = (h, f) => { const n = parseInt(h.slice(1), 16); return ((Math.round(((n >> 16) & 255) * f)) << 16) | ((Math.round(((n >> 8) & 255) * f)) << 8) | Math.round((n & 255) * f); };
    const fkey = 'eqframe_' + item.rarity;
    const layers = [];
    layers.push({ img: this.add.rectangle(x, y - 6, 72, 72, dk(col, 0.32), 1).setDepth(47).setScale(0.1), s: 0.5 });
    if (this.textures.exists(fkey)) layers.push({ img: this.add.image(x, y - 6, fkey).setDepth(48).setScale(0.1), s: 0.5 });
    layers.push({ img: this.add.image(x, y - 6, key).setDepth(49).setScale(0.1), s: 0.44 });
    for (const L of layers) {
      this.tweens.add({ targets: L.img, scale: L.s, y: topY, duration: 280, ease: 'Back.Out' });
      this.tweens.add({ targets: L.img, y: topY - 14, alpha: 0, delay: 1000, duration: 520, ease: 'Quad.In', onComplete: () => L.img.destroy() });
    }
  }

  // 装備ドロップ: 宝箱が落ちて開く演出 → フタが開いた瞬間に中身(装備ポップ)を出す。
  // items は1個でも配列(金の格上ドロップ複数)でも可。TreasureFx が無ければ即ポップにフォールバック。
  spawnEquipChest(x, y, items) {
    const arr = Array.isArray(items) ? items : [items];
    if (!arr.length) return;
    const RC = window.Equipment && window.Equipment.RARITY_COLOR;
    // レア色は最上位のものを採用 (箱の光/キラキラの色)
    const order = (window.Equipment && window.Equipment.RARITIES) || [];
    let best = arr[0];
    for (const it of arr) if (order.indexOf(it.rarity) > order.indexOf(best.rarity)) best = it;
    const color = (RC && RC[best.rarity]) || '#ffd24b';
    const grade = window.TreasureFx ? window.TreasureFx.gradeForRarity(best.rarity) : 0; // レア別で箱の見た目/色
    const n = arr.length;
    const reveal = () => arr.forEach((it, i) => this.spawnEquipIcon(x + (n > 1 ? (i - (n - 1) / 2) * 26 : 0), y, it));
    if (window.TreasureFx && window.TreasureFx.drop) window.TreasureFx.drop(this, x, y, { grade, color, onOpen: reveal });
    else reveal();
  }

  // 仲間が直接手に入った(玉ドロップ)瞬間: 豪華な高レア宝箱＋ちょっと豪華な欠片＋「〇〇 GET！」案内。
  spawnRecruitChest(x, y, id, name) {
    const C = window.Collection;
    const sp = C && C.speciesById ? C.speciesById(id) : null;
    const star = Math.max(1, Math.min(5, (sp && sp.rarity) || 1));
    const CHAR_COL = { 1: '#c9d2da', 2: '#5fe06a', 3: '#4aa8ff', 4: '#b95fe0', 5: '#ffcf3a' };
    const color = CHAR_COL[star];
    const grade = star >= 5 ? 5 : star >= 4 ? 4 : 3; // 仲間は最低でもエピック級の豪華な箱
    const reveal = () => {
      if (window.TreasureFx && window.TreasureFx.shardPop) window.TreasureFx.shardPop(this, x, y - 4, { color, fancy: true });
      this.spawnGetPopup(x, y - 12, name, color);
      this.showBanner('★ ' + name + ' をなかまにした！');
    };
    if (window.TreasureFx && window.TreasureFx.drop) window.TreasureFx.drop(this, x, y, { grade, color, onOpen: reveal });
    else reveal();
  }

  // 「〇〇 GET！」の入手案内ポップ (仲間入手用。跳ねて少し残ってから上へ消える)。
  spawnGetPopup(x, y, name, color) {
    const t = this.add
      .text(x, y, name + ' GET！', {
        fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '18px', color: '#fff7c8', fontStyle: 'bold', stroke: '#4a0d28', strokeThickness: 6,
        backgroundColor: 'rgba(24,8,18,0.62)', padding: { x: 9, y: 4 },
      })
      .setOrigin(0.5).setDepth(48).setScale(0.5);
    t.setShadow(0, 0, color || '#ffe27a', 10, true, true); // レア色のグロー
    this.tweens.add({ targets: t, scale: 1.15, duration: 240, ease: 'Back.Out' });
    this.tweens.add({ targets: t, scale: 1.0, delay: 240, duration: 200, ease: 'Quad.Out' });
    this.tweens.add({ targets: t, y: y - 32, alpha: 0, delay: 1000, duration: 600, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // クリティカル時の見た目フィードバック: 被弾者の頭上にダメージ数字を大きく・黄色で表示。
  // 通常ヒットでは出さない(クリと分かれば十分)。少し跳ねて消える。
  spawnCritPopup(victim, dmg) {
    const x = this.worldToScreenX(victim.worldX);
    const y = SPRITE_BASELINE_Y - victim.cfg.headHeight * victim.scale * 0.7;
    const t = this.add
      .text(x, y, dmg + '!', {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '20px', color: '#ffe066', fontStyle: 'bold', stroke: '#7a3b00', strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(49);
    t.setScale(0.6);
    this.tweens.add({ targets: t, scaleX: 1, scaleY: 1, duration: 130, ease: 'Back.Out' });
    this.tweens.add({ targets: t, y: y - 26, alpha: 0, duration: 750, delay: 130, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // 通常ヒットのダメージ数字。クリより小さく・白めで、クリの黄色大文字と差別化。
  // 素早く上へ流れて消える(手数が多いので短命・控えめに)。
  spawnDamagePopup(victim, dmg) {
    const x = this.worldToScreenX(victim.worldX);
    const y = SPRITE_BASELINE_Y - victim.cfg.headHeight * victim.scale * 0.7;
    const t = this.add
      .text(x, y, '' + dmg, {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '13px', color: '#ffffff', fontStyle: 'bold', stroke: '#20161c', strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(46)
      .setAlpha(0.92);
    this.tweens.add({ targets: t, y: y - 20, alpha: 0, duration: 560, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // 同時に前方へ存在させたい敵数 (地域進行で序盤少→終盤多)。例: 2〜5。
  targetEnemyCount() {
    return Phaser.Math.Clamp(SPAWN.baseCount + Math.floor(this.stage / SPAWN.perStage), SPAWN.baseCount, SPAWN.maxCount);
  }

  clearEnemies() {
    for (const e of this.enemies) this.destroyUnit(e);
    this.enemies = [];
    this.boss = null; // ボスも enemies に含まれるので参照を落とす (バーは呼び出し側で制御)
  }

  // 途切れない補充: 目標数に満たなければ、間隔をあけて前方から1体ずつ湧かせる。
  // ウェーブ-1: WAVE_PLAN の各波を順に供給(count体撃破で次波)。全波クリアでボスを1体出す。
  maintainSpawns(dt) {
    const plan = this.wavePlan || stageWavePlan(this.stage); // 保険: 未設定なら生成
    // 現波の規定数(count)を撃破しきったら次波へ。余剰は繰り越し(通常0)。
    while (this.waveIndex < plan.length && this.waveKills >= plan[this.waveIndex].count) {
      this.waveKills -= plan[this.waveIndex].count;
      this.waveIndex += 1;
      this.waveSpawned = 0; // 次波は0から湧かせ直す
    }
    // 全波クリア = ステージ終端。雑魚の補充は止め、ボスを1体出す(既存フロー)。
    if (this.waveIndex >= plan.length) {
      if (!this.boss && !this.bossDefeated) this.spawnBoss();
      else if (this.boss) this.maintainBossAdds(dt); // ボス生存中は同系統のお供を供給
      return;
    }
    const wave = plan[this.waveIndex];
    // 現波の count 体まで湧かせる。湧かせ切ったら供給停止(残りを倒すと上で次波へ)。
    if (this.waveSpawned >= wave.count) return;
    this.spawnTimer = (this.spawnTimer || 0) - dt;
    const maxAlive = wave.maxAlive || this.targetEnemyCount(); // 同時上限は波定義から(未指定は従来式)
    if (this.enemies.length >= maxAlive) return;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = SPAWN.intervalMs / 1000;
    this.spawnOneAhead(wave); // 現波の強さ倍率を渡す
    this.waveSpawned += 1;
  }

  // 前方 (右) に1体湧かせる。既存の最前列のさらに前、かつプレイヤーから aheadMin 以上
  // 前方 (画面右手前〜外) に置くので、画面中央に唐突に現れず流れ込んでくる。
  spawnOneAhead(wave) {
    let frontX = this.viewAnchorX(); // 後方キャスト時は前線基準で前方に湧かせる (近接時は player と一致)
    for (const e of this.enemies) if (e.worldX > frontX) frontX = e.worldX;
    const base = Math.max(this.viewAnchorX() + SPAWN.aheadMin, frontX + SPAWN.spacing);
    const e = this.spawnEnemyAt(base + Math.random() * SPAWN.jitter, wave); // wave=現波の強さ倍率(省略可)
    e.cooldown = e.interval * (0.3 + Math.random() * 0.9); // desync first strikes
    this.enemies.push(e);
  }

  // pick the next foe's species: rare gold/silver crows anywhere, else the biome
  // pool (which always includes the ever-present black crow).
  pickEnemyId() {
    const r = Math.random();
    if (r < RARE_CROW.gold) return 'crow_gold';
    if (r < RARE_CROW.gold + RARE_CROW.silver) return 'crow_silver';
    const bi = this.mapIndex;
    const themed = ENEMY_POOLS[bi] || [];
    const aff = AFFINITY[bi] || [];
    // themed foes (weighted x2 to stay prominent) + slimes/メイ友 on every map +
    // extra copies of the biome's matching color (affinity) so it shows up more
    const pool = themed.concat(themed, UNIVERSAL, aff, aff);
    return pool.length ? pool[(Math.random() * pool.length) | 0] : 'accmarl';
  }

  // spawn a stage-scaled foe at worldX。forceId 指定でその種を強制(ボスのお供=同系統に使う)。
  spawnEnemyAt(worldX, wave, forceId) {
    const id = forceId || this.pickEnemyId();
    const cfg = SPRITES[id] || SPRITES.accmarl;
    if (window.Collection && window.Collection.markSeen) window.Collection.markSeen(id); // 図鑑解禁
    // メイ友 are 1.3x larger in the 自宅 map only
    const scaleMul = id.indexOf('crow_') === 0 && this.mapIndex === 12 ? MEIYU_HOME_SCALE : 1;
    const stats = this.enemyStatsForStage();
    if (wave) { // ウェーブ-1: 波ごとの強さ倍率 (hpScale=HP/防御系, atkScale=攻撃系)
      const hs = wave.hpScale || 1, as = wave.atkScale || 1;
      stats.maxHp = Math.round(stats.maxHp * hs);
      stats.def = Math.round(stats.def * hs);
      stats.magicRes = Math.round(stats.magicRes * hs);
      stats.atk = Math.max(1, Math.round(stats.atk * as));
      stats.magic = Math.max(1, Math.round(stats.magic * as));
    }
    const e = this.makeUnit({
      worldX,
      speed: MOVE.ENEMY_SPEED,
      stats,
      sprite: cfg,
      facing: -1,
      attackRange: cfg.range || MOVE.ATTACK_RANGE,
      scaleMul,
      depth: DEPTH.enemy, // behind the party
    });
    e.speciesId = id; // drives shard / 玉 drops on defeat
    this.applySkill(e, id, cfg); // skillType に応じた射程・遠隔フラグ・攻撃間隔
    return e;
  }

  // ボス戦のお供 id: ボスと同系統(family)を優先。バイオームの同系統→全species の同系統→
  // ボス種の弱体コピー、の順。family 無しのボス(ミラー)はバイオームの雑魚を返す。金銀メイ友は除外。
  familyOf(id) {
    return (SPECIES_TAGS[id] && SPECIES_TAGS[id].family) ||
      (window.Collection && window.Collection.speciesById ? (window.Collection.speciesById(id) || {}).family : null) || null;
  }
  pickAddId() {
    const bonus = (id) => id.indexOf('crow_gold') === 0 || id.indexOf('crow_silver') === 0;
    const pool0 = (ENEMY_POOLS[this.mapIndex] || []).filter((id) => SPRITES[id] && !bonus(id));
    let pool;
    if (this.bossFamily) {
      pool = pool0.filter((id) => this.familyOf(id) === this.bossFamily);
      if (!pool.length) pool = Object.keys(SPECIES_TAGS).filter((id) => SPECIES_TAGS[id].family === this.bossFamily && SPRITES[id] && !bonus(id));
      if (!pool.length && this.bossId && SPRITES[this.bossId]) pool = [this.bossId];
    } else {
      pool = pool0;
    }
    return pool.length ? pool[(Math.random() * pool.length) | 0] : 'accmarl';
  }
  // ボス生存中: 同系統のお供を継続供給(同時上限 BOSS_ADDS.maxAlive、ボスは除外)。
  maintainBossAdds(dt) {
    if (!BOSS_ADDS.enabled) return;
    let adds = 0;
    for (const e of this.enemies) if (e !== this.boss) adds += 1;
    if (adds >= BOSS_ADDS.maxAlive) return;
    this.addTimer = (this.addTimer || 0) - dt;
    if (this.addTimer > 0) return;
    this.addTimer = BOSS_ADDS.intervalMs / 1000;
    for (let i = 0; i < BOSS_ADDS.perSpawn && adds + i < BOSS_ADDS.maxAlive; i++) {
      let frontX = this.viewAnchorX();
      for (const e of this.enemies) if (e.worldX > frontX) frontX = e.worldX;
      const base = Math.max(this.viewAnchorX() + SPAWN.aheadMin, frontX + SPAWN.spacing);
      const e = this.spawnEnemyAt(base + Math.random() * SPAWN.jitter, { hpScale: BOSS_ADDS.hpScale, atkScale: BOSS_ADDS.atkScale }, this.pickAddId());
      e.cooldown = e.interval * (0.3 + Math.random() * 0.9);
      this.enemies.push(e);
    }
  }

  // 種族の skillType をユニットに反映: 近接=体サイズ基準の短射程、orb=長射程の遠隔。
  // 攻撃間隔は cdMul を反映 (flurry は速い等)。敵・ボス共通で使う。
  applySkill(e, id, cfg) {
    const sp = window.Collection && window.Collection.speciesById ? window.Collection.speciesById(id) : null;
    const skill = (sp && sp.skillType) || DEFAULT_SKILL;
    const role = (sp && sp.role) || 'physical';
    const sk = SKILLS[skill] || SKILLS[DEFAULT_SKILL];
    e.skill = skill;
    e.role = role;
    e.element = (sp && sp.element) || 'neutral'; // 属性(第2段)。未設定種は neutral
    e.hitFx = (sp && HIT_BY_FAMILY[sp.family]) || HIT_DEFAULT; // 近接ヒットをファミリーで割り当て
    e.uniqueSkill = (sp && sp.uniqueSkill) || null; // 固有技(必殺技)。発動は敵ではボス/格上のみ(stepループでgate)
    e.ranged = skill === 'orb';
    e.fieldKind = skill === 'field' ? (role === 'support' ? 'heal' : role === 'ailment' ? 'slow' : null) : null;
    e.setter = !!e.fieldKind;
    e.noAttack = !!(sp && sp.noDirectAttack);
    // 特殊ボーナス敵(金銀メイ友): 後方陣取り・非攻撃・逃走の専用ルートに入れるフラグ。
    e.isBonusEnemy = !!(sp && sp.isBonusEnemy);
    e.bonusType = sp ? (sp.bonusType || null) : null; // 'loot'(金) / 'exp'(銀)
    if (e.isBonusEnemy) {
      e.noAttack = true; // 念のため(直接攻撃しない)
      e.fleeing = false; // 逃走(走り去り)中か
      e.fleeTimer = BONUS.flee[e.bonusType === 'loot' ? 'gold' : 'silver']; // 討伐猶予(秒)
    }
    e.attackRange = e.ranged ? sk.range : (cfg.range || MOVE.ATTACK_RANGE);
    e.interval = e.baseInterval * sk.cdMul;
    e.cooldown = e.interval;
    e.cooldownMax = e.interval;
    // 固有技ゲージ(ult機構を流用): uniqueSkill を持てば初期化(発動可否は stepループのgateで敵種別判定)。
    if (e.uniqueSkill) { e.ultCdMax = e.baseInterval * (e.uniqueSkill.cdMul || ULT.cdMul); e.ultCd = e.ultCdMax; }
    // 敵は個体値が無いので、移動速度に±ジッターをかけて同種でも動きを散らす。
    this.applyMoveProfile(e, sp, MOVE.ENEMY_SPEED, null);
  }

  // 種族の「重さ」(family/box/role)から移動速度・被ノックバック・踏み込みを個体ごとに決める。
  // base=側の基準速度。ivSpd を渡せば個体値(±20%)を反映、無ければ敵用ジッターで散らす。
  applyMoveProfile(unit, sp, base, ivSpd) {
    const prof = MOVE_PROFILE[moveArchetype(sp)] || MOVE_PROFILE.mid;
    let f;
    if (ivSpd != null) f = 1 + (ivSpd - 1) * SPEED_IV_STRENGTH; // 入手個体の個体値
    else f = 1 + (Math.random() * 2 - 1) * ENEMY_SPEED_JITTER; // 敵のランダム個体差
    unit.speed = base * prof.speedMul * f;
    unit.kbMul = prof.kbMul; // 被ノックバック倍率 (受け)
    unit.kbPower = prof.kbPower; // 与ノックバック倍率 (攻め; 重いキャラほど飛ばす)
    unit.lungeMul = prof.speedMul; // 踏み込み量も重さに連動
  }

  // この地域のボスのベース敵 id: 手動指定があればそれ。無ければプールをレア順に並べ、
  // 上位3体の中からランダムに1体を選ぶ (毎回同じボスにならず変化をつける)。
  bossBaseId(bi) {
    if (BOSS_OVERRIDE[bi]) return BOSS_OVERRIDE[bi];
    const pool = ENEMY_POOLS[bi] || [];
    if (!pool.length) return 'accmarl';
    const rarity = (id) => (window.Collection && window.Collection.rarityOf ? window.Collection.rarityOf(id) : 0);
    const top = pool.slice().sort((a, b) => rarity(b) - rarity(a)).slice(0, 3); // レア高い順 上位3
    return top[(Math.random() * top.length) | 0];
  }

  // ステージ終端ボスを出現させる。地域最高レア敵の強化版インスタンス (family/role/
  // skillType はベースを継承)。サイズは1.5倍だが窓の高さに収まるようクランプする。
  spawnBoss() {
    this.clearEnemies(); // 残った雑魚は退場させ、ボスに集中させる
    if (this.stage === STAGE.total) { this.spawnMirrorBoss(); return; } // 周回ラスト=反転ミラー
    const id = this.bossBaseId(this.mapIndex);
    this.bossId = id; this.bossFamily = (SPECIES_TAGS[id] || {}).family || null; // お供(同系統)用
    this.addTimer = BOSS_ADDS.intervalMs / 1000; // 登場直後は単騎、少し遅れて供回りが来る
    const cfg = SPRITES[id] || SPRITES.accmarl;
    if (window.Collection && window.Collection.markSeen) window.Collection.markSeen(id);
    // サイズ: cfg.scale*1.5。ただし頭頂が topMargin より上に出ないようクランプ(縮小はしても拡大はしない)
    const desired = cfg.scale * BOSS.scale;
    const maxByHeight = (SPRITE_BASELINE_Y - BOSS.topMargin) / cfg.headHeight;
    const eff = Math.min(desired, maxByHeight);
    const scaleMul = eff / cfg.scale;
    const base = this.enemyStatsForStage();
    // 後半ステージのボスほど硬い: HP倍率 = hpMul + 地域深度 × hpMulPerTier (atkは据え置きで理不尽死回避)
    const bTier = Math.max(0, Math.min(WAVE_CURVE.maxTier, Math.floor((Math.max(1, this.stage) - 1) / STAGE.perMap)));
    const bossHpMul = BOSS.hpMul + bTier * (BOSS.hpMulPerTier || 0);
    const stats = {
      maxHp: Math.round(base.maxHp * bossHpMul),
      atk: Math.max(1, Math.round(base.atk * BOSS.atkMul)),
      def: base.def, // ボスも9種を引き継ぐ (攻撃倍率はatk/magicのみ; 防御は等倍)
      magic: Math.max(1, Math.round(base.magic * BOSS.atkMul)),
      magicRes: base.magicRes,
      critRate: base.critRate,
      critDmg: base.critDmg,
      cooldown: base.cooldown,
    };
    const e = this.makeUnit({
      worldX: this.viewAnchorX() + SPAWN.aheadMin, // 後方キャスト時は前線基準 (近接時は player と一致)
      speed: MOVE.ENEMY_SPEED,
      stats,
      sprite: cfg,
      facing: -1,
      attackRange: (cfg.range || MOVE.ATTACK_RANGE) + 12, // 大柄なので少し広く立つ
      scaleMul,
      depth: DEPTH.boss, // バー含め最前面 (大きくしてバーと被ってよい)
    });
    e.speciesId = id;
    e.isBoss = true;
    this.applySkill(e, id, cfg); // ベースの skillType を継承 (近接/遠隔)
    if (!e.ranged) e.attackRange = (cfg.range || MOVE.ATTACK_RANGE) + 12; // 大柄なので少し広く立つ
    e.cooldown = e.interval * 0.6;
    // 強調: アウトラインを赤系の強めの縁取りにしてボスと分かるように
    for (const s of e.outline) s.setTintFill(BOSS.auraColor).setAlpha(BOSS.auraAlpha);
    // 頭上の通常HPバーは隠す (巨大ではみ出すので専用の上部バーを使う)
    const b = e.bars;
    [b.hpBg, b.hpFill, b.cdBg, b.cdFill].forEach((r) => r.setVisible(false));
    this.boss = e;
    this.enemies.push(e);
    this.showBossBar(cfg.displayName || id);
    this.showBanner('BOSS ' + (cfg.displayName || id));
  }

  // 周回ラストボス「うつし身」: 主人公(hagumay)の色反転クローン。実効ステ(装備/パッシブ/Lv込み)×mul、
  // 攻速/クリは主人公と同値。ソロでは主人公を上回れない=育てた仲間のDPSで削り切る前提。
  spawnMirrorBoss() {
    const cfg = SPRITES.hagumay;
    const p = this.player, m = MIRROR_BOSS.mul;
    const stats = {
      maxHp: Math.max(1, Math.round(p.maxHp * m)),
      atk: Math.max(1, Math.round(p.atk * m)),
      def: Math.round(p.def * m),
      magic: Math.max(1, Math.round(p.magic * m)),
      magicRes: Math.round(p.magicRes * m),
      critRate: p.critRate, critDmg: p.critDmg,
      cooldown: p.baseInterval || p.interval || 1, // 攻速は主人公と同値
    };
    const desired = cfg.scale * BOSS.scale;
    const maxByHeight = (SPRITE_BASELINE_Y - BOSS.topMargin) / cfg.headHeight;
    const scaleMul = Math.min(desired, maxByHeight) / cfg.scale;
    const e = this.makeUnit({
      worldX: this.viewAnchorX() + SPAWN.aheadMin,
      speed: MOVE.ENEMY_SPEED, stats, sprite: cfg, facing: -1,
      attackRange: PLAYER_RANGE + 12, scaleMul, depth: DEPTH.boss,
    });
    e.speciesId = 'hagumay'; e.isBoss = true; e.isMirror = true;
    this.bossId = 'hagumay'; this.bossFamily = null; // ミラーは系統無し→お供はバイオームの雑魚
    this.addTimer = BOSS_ADDS.intervalMs / 1000;
    this.applySkill(e, 'hagumay', cfg); // hagumayは種族データ無し→既定スキル(物理近接)
    e.attackRange = (cfg.range || MOVE.ATTACK_RANGE) + 12;
    e.interval = e.baseInterval; e.cooldownMax = e.interval; e.cooldown = e.interval * 0.6; // 攻速=主人公
    e.hitFx = PLAYER_HIT;
    // 色反転: WebGL postFX(カラーマトリクス negative)で本物の反転。無ければ暗色シルエットにフォールバック。
    if (e.sprite && e.sprite.postFX && e.sprite.postFX.addColorMatrix) {
      e.sprite.postFX.addColorMatrix().negative();
    } else if (e.sprite && e.sprite.setTintFill) {
      e.sprite.setTintFill(0x223047);
    }
    for (const s of e.outline) s.setTintFill(MIRROR_BOSS.auraColor).setAlpha(MIRROR_BOSS.auraAlpha);
    const b = e.bars;
    [b.hpBg, b.hpFill, b.cdBg, b.cdFill].forEach((r) => r.setVisible(false));
    this.boss = e;
    this.enemies.push(e);
    this.showBossBar(MIRROR_BOSS.name);
    this.showBanner('★ ' + MIRROR_BOSS.name + ' ★');
  }

  // 周回ラストボス撃破の特別報酬: 格上装備を確定ドロップ(宝箱演出つき)。
  grantMirrorReward(x, y, victim) {
    const E = window.Equipment;
    this.spawnBonusPopup(x, y - 30, '★ 周回突破ボーナス ★', '#c9a0ff');
    if (E && E.dropFromGold) {
      const drops = E.dropFromGold({
        dropStats: { atk: victim.atk, def: victim.def, magic: victim.magic, magicRes: victim.magicRes, hp: victim.maxHp },
        stage: this.dropIlvl(),
      });
      if (drops && drops.length) this.spawnEquipChest(x, y - 12, drops);
    }
  }

  // --- boss HP bar (画面上部に固定した専用の太いバー) ---
  makeBossBar() {
    const w = VIEW_W - 96;
    const x = VIEW_W / 2;
    const y = 11;
    this.bossBar = {
      w,
      bg: this.add.rectangle(x, y, w + 6, 13, 0x140a10).setOrigin(0.5).setDepth(50).setStrokeStyle(2, 0x5a1020),
      fill: this.add.rectangle(x - w / 2, y, w, 9, 0xff4d6d).setOrigin(0, 0.5).setDepth(51),
      name: this.add
        .text(x, y, '', {
          fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, sans-serif',
          fontSize: '11px', color: '#ffe0e6', stroke: '#5a1020', strokeThickness: 3,
        })
        .setOrigin(0.5)
        .setDepth(52),
    };
    this.hideBossBar();
  }
  showBossBar(name) {
    if (!this.bossBar) return;
    this.bossBar.name.setText('BOSS  ' + name);
    this.bossBar.bg.setVisible(true);
    this.bossBar.fill.setVisible(true);
    this.bossBar.name.setVisible(true);
  }
  hideBossBar() {
    if (!this.bossBar) return;
    this.bossBar.bg.setVisible(false);
    this.bossBar.fill.setVisible(false);
    this.bossBar.name.setVisible(false);
  }
  updateBossBar() {
    if (!this.bossBar || !this.boss) return;
    const r = Phaser.Math.Clamp(this.boss.hp / this.boss.maxHp, 0, 1);
    this.bossBar.fill.width = this.bossBar.w * r;
    this.bossBar.fill.fillColor = r > 0.5 ? 0xff4d6d : r > 0.25 ? 0xff7a3d : 0xffd24a;
  }

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05); // clamp big stalls
    this.bgTime += dt * 30; // ~0.5 per 60fps frame, matching the source animation
    this.elapsedSec = (this.elapsedSec || 0) + dt; // real-time clock for map_2 anims

    if (this.bgOnly) {
      this.draw(); // snapshot mode: animate + paint the background only
      return;
    }

    // tell the collection layer whether combat is live, so the 編成 switch
    // cooldown only applies while actually fighting (free to arrange otherwise).
    if (window.Collection && window.Collection.setBattleActive)
      window.Collection.setBattleActive(this.state === 'fighting');

    // 前方に敵が途切れないよう随時補充 (entering/fighting 中はずっと)
    if (this.state === 'entering' || this.state === 'fighting') this.maintainSpawns(dt);

    this.tickAuras(dt); // ★4 常時オーラの効果適用＋表示更新 (装着者に追従。常駐で見える)

    if (this.state === 'entering') {
      this.stepEnter(dt); // walk in from the left edge (camera held)
    } else if (this.state === 'fighting') {
      this.stepKnockback(dt); // integrate launch velocity + hop first
      this.tickTier3(dt); // ★3条件効果(連続ヒット減衰/加速バースト/低HP回復)の時間処理
      this.stepBattle(dt); // group brawl: each unit chases its nearest target and strikes
    } else if (this.state === 'clear') {
      this.timer -= dt; // hold on the STAGE CLEAR celebration, then walk off
      if (this.timer <= 0) this.state = 'exiting';
    } else if (this.state === 'exiting') {
      this.stepExit(dt);
    } else if (this.state === 'down') {
      this.timer -= dt;
      if (this.timer <= 0) this.resetStage();
    }

    if (this.state !== 'fighting') this.stepFormation(dt); // column while travelling
    this.tickReactions(dt); // let hit reactions resolve in every state
    this.tickStatuses(dt); // 状態異常の持続/解除 (第3段-B2。効果はB3)
    this.tickStatusFx(); // 状態異常オーバーレイの追従表示 (付与中だけ本体に重ねる)
    // camera is frozen during the clear celebration + exit (party walks out of
    // the held frame) and during the entrance (party walks in from the left);
    // it follows again once the player has walked to its on-screen spot.
    if (this.state !== 'clear' && this.state !== 'exiting' && this.state !== 'entering')
      this.stepCamera(dt);
    this.updateBullets(dt); // orb 弾の飛翔・命中・破棄
    this.draw();
    this.updateBossBar(); // ボス戦中の上部HPバーを更新
    this.drawDebug();
  }

  // Stage cleared: celebrate, then the player (and future allies) run off-screen.
  startStageClear() {
    this.clearEnemies(); // any leftover foes of the final wave retreat
    this.clearBullets(); // 飛んでいる弾も掃除
    this.clearFields(); // 設置エリアも掃除
    this.state = 'clear';
    this.timer = CLEAR.bannerTime;
    this.showClearBanner();
    this.spawnUnitFx(this.player, 'victory', 1400, 1.4); // 勝利演出(金の大輪＋星屑)
  }

  // Stage entrance: the party walks in from the left edge while the camera is
  // held (mirror of stepExit). Ends once the player reaches its on-screen spot,
  // then normal advancing + camera-follow take over.
  stepEnter(dt) {
    this.player.worldX += MOVE.ADVANCE_SPEED * dt;
    this.chargeWhileAdvancing(dt);
    if (this.worldToScreenX(this.player.worldX) >= CAM.ENTER_TO_SCREEN_X) {
      this.state = 'fighting'; // 入場後はそのまま乱戦へ (敵は前方から流れ込む)
      this.phase = 'inRange';
    }
  }

  // Run the party to the right, off the (frozen) screen, then go to next stage.
  stepExit(dt) {
    this.player.worldX += CLEAR.exitSpeed * dt;
    if (this.worldToScreenX(this.player.worldX) > VIEW_W + CLEAR.offMargin) {
      this.doStageTransition();
    }
  }

  doStageTransition() {
    if (this.loopStage) {
      // farm mode: replay the SAME stage — just reset its kills (keep stage/map)
      this.stageKills = 0;
      this.showBanner(this.stageBannerText()); // ハイフン無し・狭スペース
    } else {
      this.advanceStage(); // bump stage/map (+ swap background), show stage banner
    }
    this.player.hp = this.player.maxHp; // refreshed for the new stage
    this.player.cooldown = this.player.interval;
    this.player.cooldownMax = this.player.interval;
    this.player.vx = 0;
    this.player.hopTime = 0;
    this.player.worldX = MOVE.PLAYER_START_X;
    this.cameraX = this.player.worldX - CAM.START_BEHIND; // enter from the left
    this.beginAdvance();
    this.repositionParty();
    this.state = 'entering';
  }

  showClearBanner() {
    const b = this.clearText;
    this.tweens.killTweensOf(b);
    b.setVisible(true).setAlpha(1).setScale(0.5);
    this.tweens.add({ targets: b, scale: 1.1, duration: 260, ease: 'Back.Out' });
    this.tweens.add({
      targets: b,
      alpha: 0,
      delay: 950,
      duration: 450,
      onComplete: () => b.setVisible(false),
    });
    this.spawnClearSparkles();
  }

  // a few gold sparkles rising around the player for the clear celebration
  spawnClearSparkles() {
    const cx = this.worldToScreenX(this.player.worldX);
    const cy = SPRITE_BASELINE_Y - 26;
    for (let i = 0; i < 8; i++) {
      const t = this.add
        .text(cx + (Math.random() * 70 - 35), cy + (Math.random() * 24 - 12), '✦', {
          fontFamily: 'Segoe UI, system-ui, sans-serif',
          fontSize: 8 + Math.floor(Math.random() * 8) + 'px',
          color: i % 2 ? '#ffe08a' : '#fff4c8',
        })
        .setOrigin(0.5)
        .setDepth(44);
      this.tweens.add({
        targets: t,
        y: t.y - 24 - Math.random() * 16,
        alpha: 0,
        duration: 700 + Math.random() * 400,
        ease: 'Quad.Out',
        onComplete: () => t.destroy(),
      });
    }
  }

  // Count down the hit-reaction timers for every unit (render-only).
  tickReactions(dt) {
    const units = this.actors().concat(this.enemies);
    for (const unit of units) {
      if (!unit) continue;
      if (unit.hurtTime > 0) unit.hurtTime = Math.max(0, unit.hurtTime - dt);
      if (unit.damageTime > 0) unit.damageTime = Math.max(0, unit.damageTime - dt);
      if (unit.attackTime > 0) unit.attackTime = Math.max(0, unit.attackTime - dt);
      if (unit.lungeTime > 0) unit.lungeTime = Math.max(0, unit.lungeTime - dt); // 踏み込み演出
      // 固有技(技-2): 一時的な被ダメ乗算の減衰(全ユニット)。切れたら等倍(1)へ戻す。
      if (unit.vulnerableTimer > 0) { unit.vulnerableTimer -= dt; if (unit.vulnerableTimer <= 0) unit.vulnerableMul = 1; }
    }
  }

  // 状態異常の汎用器 (第3段-B2)。全ユニットの statuses を毎フレーム減衰し、期限切れ key を削除する。
  // ここでは減衰・削除のみ (効果=燃焼/鈍足/魔防ダウンの中身は B3 で key ごとに足す)。tickReactions と同型。
  tickStatuses(dt) {
    const units = this.actors().concat(this.enemies);
    for (const unit of units) {
      if (!unit || !unit.statuses) continue;
      const st = unit.statuses;
      for (const key in st) {
        const s = st[key];
        s.remaining -= dt;
        if (s.remaining <= 0) delete st[key]; // 解除
      }
      // burn(炎・第3段-B3): 毎秒 mag の固定DoT。防御減衰・相性・被ダメパッシブを通さない素通し。
      // hp>0 のみに効かせ、削り切ったら onDefeated を1回だけ呼ぶ(撃破/ドロップ/経験値は既存フロー)。
      if (st.burn && unit.hp > 0) {
        unit.hp -= st.burn.mag * dt;
        if (unit.hp <= 0) this.onDefeated(unit);
      }
    }
  }

  // 状態異常の付与/リフレッシュ (第3段-B2)。同 key 再付与は remaining/mag を上書き (スタックしない)。
  applyStatus(unit, key, duration, mag) {
    if (!unit || !unit.statuses) return;
    const s = unit.statuses[key];
    if (s) { s.remaining = duration; s.mag = mag; }
    else unit.statuses[key] = { remaining: duration, mag: mag };
  }

  // Integrate knockback launch velocity (decelerating via friction) and the
  // cosmetic hop timer. This is what makes the victim fly back softly.
  stepKnockback(dt) {
    const units = this.actors().concat(this.enemies);
    for (const unit of units) {
      if (!unit) continue;
      if (unit.vx !== 0) {
        unit.worldX += unit.vx * dt;
        unit.vx *= Math.exp(-KNOCK.friction * dt); // smooth ease-out
        if (Math.abs(unit.vx) < 1) unit.vx = 0;
        unit.moveVel = 0; // 吹っ飛び中は接近速度をリセット → 復帰時に0から加速(急発進しない)
      }
      if (unit.hopTime > 0) unit.hopTime = Math.max(0, unit.hopTime - dt);
    }
  }

  // a unit still flying from a hit is "recoiling" and doesn't self-propel
  isRecoiling(unit) {
    return Math.abs(unit.vx) > KNOCK.recoilCutoff;
  }

  // そのユニットが描画範囲(小窓)内にいるか。画面外の敵設置型が勝手にフィールドを
  // 出さないよう、設置の発動条件に使う。
  isOnScreen(unit) {
    const sx = this.worldToScreenX(unit.worldX);
    return sx >= -8 && sx <= VIEW_W + 8;
  }

  // Group melee: every unit independently chases its assigned target and strikes
  // on its own clock. Each stops at its own reach (range), so different types
  // stand at different distances and the swings desync naturally.
  stepBattle(dt) {
    this.assignTargets();
    this.updateFields(dt); // エリアの寿命/表示/効果(回復・鈍足) を先に処理し slowMul を確定
    // caster(magic/support)ロール時のみ、隊列アンカーを前線仲間へ一本化 (前線=独立ドライバ／
    // プレイヤー=後方従属)。近接(special=null)時は player.worldX / PLAYER_TIER のまま = 従来と完全同一。
    const prevAX = this._anchorX;
    const prevFront = this._casterFront;
    const casterMode = !!(this.player && (this.player.ranged || this.player.setter));
    const front = casterMode ? this.frontLineAlly() : null;
    this._casterFront = front;
    this._anchorX = front ? front.worldX : this.player.worldX;
    this._anchorTier = front ? front.tier : PLAYER_TIER;
    // アンカーが不連続に変化したフレーム(前線仲間の入替/復帰スナップ/ステージ遷移でのworldXジャンプ)は、
    // 高速スライドで無理に追従せずスナップ(or 静止)で済ませる。組織的移動(≦数px/frame)では発火しない。
    this._anchorTeleport = casterMode && (prevAX == null || front !== prevFront ||
      (!!front && Math.abs(this._anchorX - prevAX) > SPECIAL_POS.snapThreshold));
    // ally side (player + allies)
    for (const h of this.actors()) {
      // ダウン中の仲間: 復活カウントを進め、終わったら全回復して復帰。間は何もしない(その場待機)。
      if (h !== this.player && h.downTimer > 0) {
        h.downTimer -= dt;
        h.vx = 0; h.moveVel = 0;
        if (h.downTimer <= 0) {
          h.hp = h.maxHp;
          h.cooldown = h.interval;
          h.cooldownMax = h.interval;
          this.restoreFromWipe(h); // ワイプから隊列へ戻す
          this.spawnBonusPopup(this.worldToScreenX(h.worldX), SPRITE_BASELINE_Y - h.cfg.headHeight * h.scale - 4, '復活!', '#9dffd9');
        }
        continue;
      }
      // 固有技(必殺技): 溜まっていれば通常行動より優先して発動(orb/setter/近接すべて)。noAttack(金銀)は対象外。
      // ゲージ(tickUlt)は攻撃CTとは独立。溜め/発動中は holdFormation で待機し通常攻撃を止める。
      if (h.uniqueSkill && h.canUlt && !h.noAttack && this.tickUlt(h, dt)) { // canUlt=上位レアのみ(ULT_ALLY_MIN_RARITY)
        if (h !== this.player) this.holdFormation(h, dt);
        if (this.state !== 'fighting') return; // 固有技でステージが片付いた場合
        continue;
      }
      // 設置型(field heal/slow): 前に出ず持ち場でエリアを置く(前のエリアが消えたら画面内で
      // 再設置)。加えて、攻撃手段ゼロを補うため弱い魔法弾も撃つ(設置とは独立したCT)。
      if (h.setter) {
        if (h !== this.player) this.holdFormation(h, dt);
        else this.positionCasterPlayer(dt); // caster: 前線あり=後方従属 / 前線なし=暫定ドライバで前進
        h.cooldown -= dt * h.slowMul * (h.hasteMul || 1) * (h.auraHaste || 1);
        if (this.isOnScreen(h)) {
          if (!h.activeField || h.activeField.life <= 0) { this.triggerAttackMotion(h); this.placeField(h); }
          this.supportShot(h);
        }
        continue;
      }
      // noDirectAttack (金銀メイ友) で setter でないもの: 攻撃せず待機
      if (h !== this.player && h.noAttack) {
        this.holdFormation(h, dt);
        continue;
      }
      h.cooldown -= dt * h.slowMul * (h.hasteMul || 1) * (h.auraHaste || 1); // 鈍足で遅く / はやあし★3,★4で速く
      const t = h.target;
      // orb(遠隔/後衛): 後方の持ち場をキープしたまま、射程内の敵へ弾を撃つ。前に出ない。
      if (h.ranged) {
        if (h !== this.player) this.holdFormation(h, dt);
        else this.positionCasterPlayer(dt); // caster: 前線あり=後方従属 / 前線なし=暫定ドライバで前進
        if (t && this.enemies.indexOf(t) >= 0 && h.cooldown <= 0) {
          if (Math.abs(t.worldX - h.worldX) <= h.attackRange) this.performAttack(h, t);
        }
        continue;
      }
      // melee(charge/flurry/暫定field/ult平常運転): 近接射程まで詰めて殴る (固有技はループ先頭で処理済み)
      if (!t || this.enemies.indexOf(t) < 0) {
        if (h !== this.player) this.holdFormation(h, dt); // 目標なし: 隊列へ待機 (被弾追従しない)
        continue; // 次フレームで最寄りへ再ターゲット
      }
      const gap = t.worldX - h.worldX;
      if (Math.abs(gap) > h.attackRange) {
        if (!this.isRecoiling(h)) {
          // 初速(speed×startFrac)から加速して詰める。0から這わず・急発進もしない。
          h.moveVel = Math.min(h.speed, Math.max(h.moveVel || 0, h.speed * MOVE.startFrac) + MOVE.accel * dt);
          let step = Math.sign(gap) * Math.min(h.moveVel * dt * h.slowMul * (h.moveBurstMul || 1) * (h.auraMoveMul || 1), Math.abs(gap) - h.attackRange);
          // プレイヤーは後方に敵がいる間は前進しない (置き去り防止)。後退は許可するので、
          // 後ろの敵が最寄りになれば振り向いて倒し、片付いたら再び前進する。
          if (h === this.player && step > 0 && this.hasEnemyBehind()) step = 0;
          let nx = h.worldX + step;
          // 近接の仲間はプレイヤー周りの帯から出ないよう束ねる(隊が離れすぎ・突出を防ぐ)。
          // 帯の外の敵は追わず、近づいてくるのを待つ。
          if (h !== this.player) {
            // 帯の基準はアンカー (caster時は前線仲間、近接時は player.worldX で従来と同一)。
            nx = Phaser.Math.Clamp(
              nx,
              this.anchorX() - COMBAT.allyLeashBack,
              this.anchorX() + COMBAT.allyLeashFront
            );
          }
          h.worldX = nx;
        }
      } else {
        h.moveVel = 0; // 射程内に到達: 接近速度をリセット (次の詰め直しはまた0から加速)
        if (h.cooldown <= 0) {
          this.performAttack(h, t);
          if (this.state !== 'fighting') return; // a defeat may have cleared the stage
        }
      }
    }
    // enemy side
    for (const e of this.enemies.slice()) {
      if (this.enemies.indexOf(e) < 0) continue;
      // 特殊ボーナス敵(金銀メイ友): 通常ロジックと分岐。後方に留まり攻撃せず、猶予で逃走。
      if (e.isBonusEnemy) { this.stepBonusEnemy(e, dt); continue; }
      if (e.noAttack) continue; // 直接攻撃しない敵 (現状プールには居ない)
      // 固有技(必殺技): 敵はボス(＋将来の格上フラグ)のみ発動。雑魚ホードは通常攻撃のまま(カオス防止)。skillType不問。
      if (e.uniqueSkill && e.isBoss && this.tickUlt(e, dt)) continue;
      e.cooldown -= dt * e.slowMul; // 鈍足エリア内は攻撃も遅く
      // 設置型の敵(field support/ailment): 前に出ず、その場でエリアを置く。ただし画面外
      // からは発動させず、カメラ内に入ってから (= プレイヤーが近づいてから) 設置する。
      // 味方サポートと同様、弱い魔法弾も撃つ(設置とは独立したCT)。
      if (e.setter) {
        if (this.isOnScreen(e)) {
          if (!e.activeField || e.activeField.life <= 0) { this.triggerAttackMotion(e); this.placeField(e); }
          this.supportShot(e);
        }
        continue;
      }
      const t = e.target;
      if (!t) continue;
      const gap = t.worldX - e.worldX;
      if (Math.abs(gap) > e.attackRange) {
        if (!this.isRecoiling(e)) {
          e.moveVel = Math.min(e.speed, Math.max(e.moveVel || 0, e.speed * MOVE.startFrac) + MOVE.accel * dt); // 初速付き
          e.worldX += Math.sign(gap) * Math.min(e.moveVel * dt * e.slowMul, Math.abs(gap) - e.attackRange);
        }
      } else {
        e.moveVel = 0;
        if (e.cooldown <= 0) this.performAttack(e, t); // skillType に応じた攻撃 (eye系は orb で遠隔等)
      }
    }
    this.separateUnits(dt); // 接敵時のすり抜け補正 (敵を近接陣の前へ保つ)
    // ボスを倒してフィールドが空になったらステージクリア。ボス未撃破の間はクリアしない
    // (ノルマ達成後はボスが居座るので enemies は空にならない)。
    if (this.state === 'fighting' && this.enemies.length === 0 && this.bossDefeated) {
      this.startStageClear();
    }
  }

  // ★3条件効果の毎フレーム処理 (味方側のみ)。連続ヒットの減衰・はやあし加速バースト・
  // タフの低HP小回復。effect量は collection の PASSIVE_DEFS.*.t3 (変数管理) を参照。
  tickTier3(dt) {
    const PD = window.Collection && window.Collection.PASSIVE_DEFS;
    if (!PD) return;
    for (const u of this.actors()) {
      if (!u || !u.t3) continue;
      // フルパワー★3: 一定時間ヒットが無ければ連続ヒット数をリセット
      if (u.comboTimer > 0) { u.comboTimer -= dt; if (u.comboTimer <= 0) u.combo = 0; }
      // はやあし★3: 周期ごとに一定時間バースト(攻撃CT/移動を加速)
      if (u.t3.swift) {
        const st = PD.swift.t3;
        u.swiftTimer -= dt;
        if (u.swiftTimer <= 0) {
          u.swiftBurst = st.dur; u.swiftTimer = st.period;
          this.spawnBonusPopup(this.worldToScreenX(u.worldX), SPRITE_BASELINE_Y - 42, '加速!', '#7be0ff');
        }
        if (u.swiftBurst > 0) { u.swiftBurst -= dt; u.hasteMul = st.haste; u.moveBurstMul = st.moveMul; }
        else { u.hasteMul = 1; u.moveBurstMul = 1; }
      } else { u.hasteMul = 1; u.moveBurstMul = 1; }
      // タフ★3: 低HP時に毎秒わずかに自動回復 (粘り)
      if (u.t3.vigor && u.hp > 0 && u.maxHp && u.hp / u.maxHp <= PD.vigor.t3.loHp) {
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * PD.vigor.t3.regenPerSec * dt);
      }
      // ★4 タイマー減衰
      if (u.shockTimer > 0) u.shockTimer -= dt; // フルパワー★4 衝撃波の内部CT
      if (u.barrierTimer > 0) u.barrierTimer -= dt;
      if (u.barrierCd > 0) u.barrierCd -= dt;
      // タフ★4: 低HPで自動バリア発動 (再使用CTあり。発動時にリング演出)
      if (u.t4 && u.t4.vigor && u.hp > 0 && u.maxHp && u.hp / u.maxHp <= PD.vigor.t4.loHp && u.barrierCd <= 0) {
        u.barrierTimer = PD.vigor.t4.dur; u.barrierCd = PD.vigor.t4.cd;
        this.spawnBurstRing(u.worldX, 44, AURA.burst.vigor);
        this.spawnBonusPopup(this.worldToScreenX(u.worldX), SPRITE_BASELINE_Y - 42, 'バリア!', '#9ec9ff');
      }
    }
  }

  // ★4 場効果(常時オーラ)の毎フレーム処理。装着者(味方)に追従する持続エリアを展開し、
  // 範囲内の味方に効果(回復/被ダメ軽減/加速)を与える。greed は撃破時に効くので表示のみ。
  // 設計の歯止め: 表示は控えめ半透明・範囲控えめ。効果はユーティリティ中心(常時%火力にしない)。
  tickAuras(dt) {
    const PD = window.Collection && window.Collection.PASSIVE_DEFS;
    if (!PD) return;
    const heroes = this.actors();
    for (const u of heroes) { u.auraDefMul = 1; u.auraHaste = 1; u.auraMoveMul = 1; } // 毎フレームリセット
    for (const owner of heroes) {
      if (!owner) continue;
      const t4 = (owner.downTimer > 0) ? {} : (owner.t4 || {}); // ダウン中はオーラ停止
      // 表示(味方周辺に追従する控えめなエリア)
      this.updateAura(owner, 'grace', t4.grace && PD.grace.t4.radius);
      this.updateAura(owner, 'guard', t4.guard && PD.guard.t4.radius);
      this.updateAura(owner, 'swift', t4.swift && PD.swift.t4.radius);
      this.updateAura(owner, 'greed', t4.greed && PD.greed.t4.radius);
      // 効果適用 (範囲内の味方へ)
      if (t4.grace) { const c = PD.grace.t4; for (const u of heroes) if (u.hp > 0 && u.hp < u.maxHp && Math.abs(u.worldX - owner.worldX) <= c.radius) u.hp = Math.min(u.maxHp, u.hp + c.hps * dt); }
      if (t4.guard) { const c = PD.guard.t4; for (const u of heroes) if (Math.abs(u.worldX - owner.worldX) <= c.radius) u.auraDefMul *= (1 - c.cut); }
      if (t4.swift) { const c = PD.swift.t4; for (const u of heroes) if (Math.abs(u.worldX - owner.worldX) <= c.radius) { u.auraHaste = Math.max(u.auraHaste, c.haste); u.auraMoveMul = Math.max(u.auraMoveMul, c.moveMul); } }
      // greed は撃破時(onDefeated)で global に効くため、ここは表示のみ
    }
  }

  // オーラ表示を1個管理 (family ごとに1枚の楕円を使い回し、装着者に追従)。radius が偽なら消す。
  // 複数オーラは同心リングになるよう family ごとに少し内側へずらし、色が潰れず見分けられるようにする。
  updateAura(owner, family, radius) {
    if (!owner.auraGfx) owner.auraGfx = {};
    let g = owner.auraGfx[family];
    if (!radius) { if (g) { g.destroy(); owner.auraGfx[family] = null; } return; }
    const inset = (AURA_ORDER[family] || 0) * 7; // 同心リング化 (重なっても色が分かる)
    const w = Math.max(16, (radius - inset) * 2);
    if (!g) {
      g = this.add.ellipse(0, SPRITE_BASELINE_Y - 2, w, Math.max(12, AURA.bandH - inset * 0.5), AURA.color[family], AURA.fillAlpha)
        .setStrokeStyle(1, AURA.color[family], AURA.ringAlpha).setDepth(AURA.depth);
      owner.auraGfx[family] = g;
    }
    g.x = this.worldToScreenX(owner.worldX);
    g.setVisible(this.isOnScreen(owner) && owner.hp > 0);
  }

  // 発火型★4の一時リング演出 (残留させない: 広がって即フェード)。
  spawnBurstRing(worldX, radius, color) {
    const e = this.add.ellipse(this.worldToScreenX(worldX), SPRITE_BASELINE_Y - 2, radius, AURA.bandH * 0.7, color, 0.18)
      .setStrokeStyle(2, color, 0.9).setDepth(AURA.depth + 1);
    this.tweens.add({ targets: e, scaleX: 2.2, scaleY: 2.2, alpha: 0, duration: 280, onComplete: () => e.destroy() });
  }

  // 一時の範囲ダメージ (発火型★4の追撃/爆発)。applyHit を介さず直接当てるので連鎖暴発しない。
  dealAreaDamage(centerX, radius, dmg, hitEnemies, color, exclude) {
    const pool = hitEnemies ? this.enemies.slice() : this.actors();
    for (const u of pool) {
      if (!u || u === exclude || u.hp <= 0) continue;
      if (Math.abs(u.worldX - centerX) > radius) continue;
      u.hp -= dmg;
      this.flash(u.sprite, color || 0xffd24b);
      if (u.hp <= 0) this.onDefeated(u);
    }
  }

  // 攻撃の実行 (skillType で分岐する1か所)。ここを差し替えれば field/ult の本来の
  // 挙動も後から足しやすい。クールタイムと攻撃モーションは共通でリセット。
  performAttack(attacker, victim) {
    attacker.cooldown = attacker.interval;
    attacker.cooldownMax = attacker.interval;
    this.triggerAttackMotion(attacker);
    const skill = attacker.skill || DEFAULT_SKILL;
    if (skill === 'orb') {
      this.fireOrb(attacker, victim); // 遠隔: 弾が当たってからダメージ
      return;
    }
    if (skill === 'field' && attacker.fieldKind) {
      this.placeField(attacker); // 設置: support=回復 / ailment=鈍足エリア
      return;
    }
    // 近接 (charge / flurry / 暫定 field(非setter) / 暫定 ult): まず踏み込みモーションを出し、
    // ヒット(ダメージ・エフェクト・ノックバック)は接触の瞬間=モーション中盤まで遅延させる。
    // こうしないと「先にダメージ→後からモーション」に見える。
    this.startLunge(attacker, ((SKILLS[skill] && SKILLS[skill].lunge) || 14) * (attacker.lungeMul || 1));
    const hit = this.computeHit(attacker, victim, { magic: false }); // 近接=物理ルート
    const contactMs = Math.max(70, (attacker.attackDurationMs || LUNGE_TIME * 1000) * 0.42);
    this.time.delayedCall(contactMs, () => {
      if (!attacker || attacker.hp <= 0 || !victim || victim.hp <= 0) return; // どちらか退場したら無効
      const valid = victim === this.player || this.enemies.indexOf(victim) >= 0 || this.allies.indexOf(victim) >= 0;
      if (!valid) return;
      if (hit == null) { this.spawnAttackFx(attacker, victim); return; } // debug無敵プレイヤー
      this.applyHit(attacker, victim, hit.dmg, null, hit.crit, hit.subDmg);
    });
  }

  // 命中ダメージ算出を1か所に集約。物理/魔法の2系統＋クリティカル。装備STEPでは affix を
  // ここに乗せる。opts.magic=true なら魔法ルート(magic vs magicRes)、false なら物理(atk vs def)。
  // opts.mul=技倍率(ult/弱弾など)。戻り値 {dmg, crit}。debugのプレイヤー無敵/3発キルもここで。
  computeHit(attacker, victim, opts) {
    const o = opts || {};
    if (this.debugMode && victim === this.player) return null; // プレイヤー無敵
    if (this.debugMode && attacker === this.player) return { dmg: Math.ceil(victim.maxHp / 3), subDmg: 0, crit: false };
    const mul = o.mul || 1;
    // 魔防ダウン(第3段-B3): victim に mres 状態があれば magicRes を mag 倍(例0.7=3割ダウン)。magicRes を読む
    // 全ダメージ(メイン魔法・物理主のサブ)に一貫適用。def(物理耐性)には効かない。B1貫通とは乗算で一本化。
    const mresMul = (victim.statuses && victim.statuses.mres) ? victim.statuses.mres.mag : 1;
    const effMagicRes = Math.max(0, (victim.magicRes || 0) * mresMul);
    // 系統で参照ステータスを切り替え: 物理=atk/def, 魔法=magic/magicRes(魔防ダウン反映)
    const power = (o.magic ? (attacker.magic != null ? attacker.magic : attacker.atk) : attacker.atk) || 1;
    const resist = o.magic ? effMagicRes : Math.max(0, victim.def || 0);
    const raw = power * mul;
    // 軽減カーブ: 耐性が高いほど通りにくいが、最低 minFrac は必ず通す(完全無効化を防ぐ)
    let dmg = Math.max(raw * COMBAT_CALC.minFrac, raw * (COMBAT_CALC.mitK / (COMBAT_CALC.mitK + resist)));
    // サブダメージ(無属性・器 第1段): 主攻撃の「反対ステ」を源にした低倍率ダメージ=死にステ解消。
    // 物理攻撃→magic源/magicRes減衰、魔法攻撃→atk源/def減衰。減衰カーブ・技倍率はメインと共通。属性は次段。
    const subPower = Math.max(0, (o.magic ? attacker.atk : attacker.magic) || 0);
    const subResist = o.magic ? Math.max(0, victim.def || 0) : effMagicRes; // 物理主のサブは magicRes 側=魔防ダウン反映
    const subRaw = subPower * COMBAT_CALC.subMul * mul;
    // 貫通(第3段-B1): 攻撃属性でサブの防御減衰の"入力(耐性)"だけ下げる。dark=完全無視/thunder=半分。倍率とは独立軸。
    // メインdmgの減衰・applyHitの被ダメパッシブは不変(闇でもてっぺき等は効く仕様)。
    const el = attacker.element || 'neutral';
    const ig = (ELEMENT_DEFS[el] && ELEMENT_DEFS[el].resistIgnore != null) ? ELEMENT_DEFS[el].resistIgnore : 0;
    const effResist = subResist * (1 - ig);
    let subDmg = Math.max(subRaw * COMBAT_CALC.minFrac, subRaw * (COMBAT_CALC.mitK / (COMBAT_CALC.mitK + effResist)));
    // 属性倍率(第2段): 攻撃者の属性でサブダメだけスカラー倍(メインは無属性)。未定義キーは1.0。neutral=1.0で第1段と同一。
    subDmg *= (ELEMENT_DEFS[el] && ELEMENT_DEFS[el].subMul != null) ? ELEMENT_DEFS[el].subMul : 1.0;
    // 属性相性(第3段-A): 攻撃属性×相手属性でサブダメだけさらに倍率(弱点突き)。順序=基本サブ→subMul→相性。
    // メインdmgには掛けない(サブのみ)。未定義/neutral絡みは1.0で第2段と同一。
    const ve = victim.element || 'neutral';
    subDmg *= (ELEMENT_MATCHUP[el] && ELEMENT_MATCHUP[el][ve] != null) ? ELEMENT_MATCHUP[el][ve] : 1.0;
    // ★3条件効果 (与ダメ側)。PD = パッシブ定義 (効果量は collection 側で変数管理)。メイン/サブ両方に同率で掛ける。
    const PD = window.Collection && window.Collection.PASSIVE_DEFS;
    if (PD && attacker.t3) {
      // フルパワー★3: 現在の連続ヒット数に応じてダメージ加速 (上限あり)
      if (attacker.t3.power) { const f = 1 + Math.min((attacker.combo || 0) * PD.power.t3.perHit, PD.power.t3.max); dmg *= f; subDmg *= f; }
      // しんしょく★3: 状態異常(鈍足エリア)中の敵への与ダメUP
      if (attacker.t3.erode && victim.slowMul != null && victim.slowMul < 1) { const f = 1 + PD.erode.t3.bonus; dmg *= f; subDmg *= f; }
    }
    // クリティカル: critRate% で発生し、ダメージに critDmg(倍率)を乗算 (物理/魔法どちらも)。1回の判定でメイン/サブ両方を倍化。
    const crit = Math.random() * 100 < (attacker.critRate || 0);
    if (crit) { const cm = (attacker.critDmg || CRIT_DEFAULT.dmg) / 100; dmg *= cm; subDmg *= cm; }
    return { dmg: Math.max(COMBAT_CALC.minDamage, Math.round(dmg)), subDmg: Math.max(0, Math.round(subDmg)), crit };
  }

  // 命中処理: ダメージ・被弾リアクション・エフェクト・ノックバック・ヒットスタン。
  // 近接でも遠隔(着弾時)でも共通で使う。攻撃側の前進はここではしない(隊列維持)。
  applyHit(attacker, victim, dmg, kbOverride, crit, subDmg) {
    subDmg = subDmg || 0; // 無属性サブダメ(反対ステ由来)。0=従来と完全同一
    // ★3条件効果 (被ダメ側)。てっぺき=一定割合カット / タフ=低HP時カット。軽減したら青く光らせる。
    // メイン(dmg)は下限1、サブ(subDmg)は0許容。この段ではサブも同じ軽減を受ける(貫通は次段)。
    const PD = window.Collection && window.Collection.PASSIVE_DEFS;
    let mitigated = false;
    if (PD && victim.t3) {
      if (victim.t3.guard) { const c = 1 - PD.guard.t3.cut; dmg = Math.max(1, Math.round(dmg * c)); subDmg = Math.max(0, Math.round(subDmg * c)); mitigated = true; }
      if (victim.t3.vigor && victim.maxHp && victim.hp / victim.maxHp <= PD.vigor.t3.loHp) {
        const c = 1 - PD.vigor.t3.cut; dmg = Math.max(1, Math.round(dmg * c)); subDmg = Math.max(0, Math.round(subDmg * c)); mitigated = true;
      }
    }
    // ★4 場効果(被ダメ側): 防御フィールド内は auraDefMul で軽減 / タフ★4 バリア中は大幅軽減。
    if (victim.auraDefMul != null && victim.auraDefMul < 1) { dmg = Math.max(1, Math.round(dmg * victim.auraDefMul)); subDmg = Math.max(0, Math.round(subDmg * victim.auraDefMul)); mitigated = true; }
    if (PD && victim.barrierTimer > 0) { const c = 1 - PD.vigor.t4.cut; dmg = Math.max(1, Math.round(dmg * c)); subDmg = Math.max(0, Math.round(subDmg * c)); mitigated = true; }
    // 固有技(技-2): 一時被ダメ乗算(>1=無防備で増 / <1=防御バフで減。beast発動後=増・golem/crystal=減)。
    if (victim.vulnerableTimer > 0 && victim.vulnerableMul !== 1) {
      const m = victim.vulnerableMul;
      dmg = Math.max(1, Math.round(dmg * m)); subDmg = Math.max(0, Math.round(subDmg * m));
      if (m < 1) mitigated = true; // 軽減時のみ青フラッシュ
    }
    // サブは被ダメ側パッシブ適用後、HP適用の直前でメインと合算(別変数のまま運び、次段で貫通/軽減対象外に拡張できる)。
    const total = dmg + subDmg;
    victim.hp -= total;
    // 属性→状態異常の付与(第3段-B2): 命中したら攻撃者属性に応じて確定付与。key付与のみで効果はB3。
    // neutral/雷/闇は status 未設定=付与なし(雷闇はB1の貫通が個性)。プレイヤーはneutral固定なので現状付かない。
    const ae = attacker.element;
    const stDef = ae && ELEMENT_DEFS[ae] && ELEMENT_DEFS[ae].status;
    if (stDef) this.applyStatus(victim, stDef.key, stDef.dur, stDef.mag);
    this.flash(victim.sprite, crit ? 0xffe066 : (mitigated ? 0x66aaff : 0xff6666)); // クリ=黄 / 軽減=青 / 通常=赤
    if (crit) { this.spawnCritPopup(victim, total); this.spawnCritFx(victim); } // クリ: 数字拡大＋会心エフェクト
    else this.spawnDamagePopup(victim, total); // 通常ヒットもダメージ数字を表示(控えめ)
    victim.hurtTime = HURT.duration;
    victim.hurtDir = attacker.facing; // reel in the knockback direction
    if (victim.cfg.anims.damage) {
      victim.damageTime = DAMAGE_ANIM_TIME;
      victim.loop = null; // force the damage anim to (re)start this frame
    }
    this.spawnAttackFx(attacker, victim);
    // ボスは重いのでノックバックを弱める。複数同時ヒットでも上限でクランプ。
    // ノックバック幅 = 基準 × 技の kb(技ごと) × 攻め手の kbPower(キャラごと) × 受け手の補正
    // (重い=受けにくい/ボスは最優先で弱める)。上限でクランプして吹っ飛びすぎを防ぐ。
    const skillKb = kbOverride != null ? kbOverride
      : (SKILLS[attacker.skill] && SKILLS[attacker.skill].kb != null ? SKILLS[attacker.skill].kb : 1);
    const recvMul = victim.isBoss ? BOSS.knockMul : (victim.kbMul || 1);
    const imp = KNOCK.impulse * skillKb * (attacker.kbPower || 1) * recvMul;
    victim.vx = Phaser.Math.Clamp(victim.vx + attacker.facing * imp, -KNOCK.maxVel, KNOCK.maxVel);
    victim.hopTime = KNOCK.hopDuration;
    // ヒットスタン: 次の攻撃を少し遅らせるが、max(現CT, stunCap) までしか伸ばさない。
    // これで連打されてもCTは上限止まりで毎フレーム溜まり続け、ノックバック中でも反撃に向かう
    // (一方的な連打ハメの防止)。すでにCTが高い(攻撃直後)場合は短縮しない。
    const stunCeil = Math.max(victim.cooldown, KNOCK.stunCap);
    victim.cooldown = Math.min(victim.cooldown + KNOCK.stunExtend, stunCeil);
    victim.cooldownMax = Math.max(victim.cooldownMax, victim.cooldown); // バー整合(無制限に伸びない)
    // ★3条件効果 (攻撃側のヒット時)。フルパワー=連続ヒット数を加算 / ねらいうち=クリ時に小回復。
    if (PD && attacker.t3) {
      if (attacker.t3.power) { attacker.combo = (attacker.combo || 0) + 1; attacker.comboTimer = PD.power.t3.window; }
      if (crit && attacker.t3.crit && attacker.hp > 0) {
        attacker.hp = Math.min(attacker.maxHp, attacker.hp + Math.round(attacker.maxHp * PD.crit.t3.healFrac));
        this.flash(attacker.sprite, 0x66ff99); // 回復を緑で示す
      }
    }
    // ★4 発火型場効果 (攻撃側)。敵に当てた時のみ・残留させない一時エリア。連鎖暴発しない直接ダメ。
    const hitEnemy = this.enemies.indexOf(victim) >= 0;
    if (PD && attacker.t4 && hitEnemy) {
      // フルパワー★4: 攻撃時に足元へ衝撃波 (内部CTで氾濫を防ぐ)。周囲の敵を追撃。
      if (attacker.t4.power && (attacker.shockTimer || 0) <= 0) {
        const c = PD.power.t4; attacker.shockTimer = c.cd;
        this.spawnBurstRing(victim.worldX, c.radius, AURA.burst.power);
        this.dealAreaDamage(victim.worldX, c.radius, Math.max(1, Math.round((attacker.atk || 1) * c.dmgFrac)), true, AURA.burst.power, victim);
      }
      // ねらいうち★4: クリ時に小範囲爆発 (誘爆)
      if (crit && attacker.t4.crit) {
        const c = PD.crit.t4;
        this.spawnBurstRing(victim.worldX, c.radius, AURA.burst.crit);
        this.dealAreaDamage(victim.worldX, c.radius, Math.max(1, Math.round((attacker.atk || 1) * c.dmgFrac)), true, AURA.burst.crit, victim);
      }
      // しんしょく★4: 状態異常(鈍足)の敵を倒すと鈍足の雲が周囲へ伝播 (一時 slow フィールド)
      if (attacker.t4.erode && victim.hp <= 0 && victim.slowMul != null && victim.slowMul < 1) {
        const c = PD.erode.t4;
        this.spawnBurstRing(victim.worldX, c.radius, AURA.burst.erode);
        this.spawnTempField(victim.worldX, c.radius, c.dur, c.mul, this.allies.indexOf(attacker) >= 0 || attacker === this.player);
      }
    }
    if (victim.hp <= 0) this.onDefeated(victim);
  }

  // 一時の鈍足フィールドを生成 (しんしょく★4 伝播)。既存 fields の仕組みに相乗りし自動で消える。
  spawnTempField(worldX, radius, dur, mul, ownerAllies) {
    if (!this.fields) this.fields = [];
    const cfg = FIELD.slow;
    const gfx = this.add.ellipse(this.worldToScreenX(worldX), SPRITE_BASELINE_Y - 2, radius * 2, FIELD.bandH, cfg.color, cfg.fillAlpha)
      .setStrokeStyle(FIELD.ringW, cfg.ring, cfg.ringAlpha).setDepth(FIELD.depth);
    const f = { x: worldX, kind: 'slow', enemySide: !ownerAllies, radius: radius, life: dur, maxLife: dur, gfx, slowMul: mul };
    this.fields.push(f);
    this.attachFieldFx(f); // 地面ゾーンの詳細表示
  }

  // charge等の「踏み込み」演出。表示だけ(worldXは動かさない)なので隊列は崩れない。
  startLunge(unit, dist) {
    unit.lungeTime = LUNGE_TIME;
    unit.lungeMax = LUNGE_TIME;
    unit.lungeDir = unit.facing;
    unit.lungeDist = dist;
  }

  // weapon-fx のテクスチャ生成を保証 (モジュール読み込みが create より遅れても安全)。
  ensureWfx() {
    if (this.wfxReady) return true;
    if (window.WeaponFX && window.WeaponFX.generateWeaponTextures) {
      window.WeaponFX.generateWeaponTextures(this);
      this.wfxReady = true;
      return true;
    }
    return false;
  }

  // orb(魔球): weapon-fx の弾を生成して飛ばす。着弾は updateBullets で判定し applyHit。
  // サポート/設置型の簡易攻撃: 射程内に対象がいてCT明けなら、魔法型より弱い魔法弾を撃つ。
  // 設置(回復/鈍足)とは独立。noDirectAttack(金銀)・画面外・CT中・対象不在/射程外では撃たない。
  supportShot(unit) {
    if (unit.noAttack || unit.cooldown > 0 || !this.isOnScreen(unit)) return;
    const t = unit.target;
    if (!t || t.hp <= 0) return;
    const valid = t === this.player || this.enemies.indexOf(t) >= 0 || this.allies.indexOf(t) >= 0;
    if (!valid || Math.abs(t.worldX - unit.worldX) > SUPPORT_SHOT.range) return;
    unit.facing = t.worldX >= unit.worldX ? 1 : -1; // 対象の方を向いて撃つ
    this.triggerAttackMotion(unit);
    this.fireOrb(unit, t, SUPPORT_SHOT);
    unit.cooldown = unit.interval * SUPPORT_SHOT.cdMul;
    unit.cooldownMax = unit.cooldown;
  }

  // opts を渡すと弱い魔法弾(サポート用)など別パラメータの弾にできる。未指定は通常 orb。
  fireOrb(attacker, victim, opts) {
    const o = opts || null;
    const hit = this.computeHit(attacker, victim, { magic: true, mul: o && o.dmgMul != null ? o.dmgMul : 1 }); // 遠隔=魔法ルート
    const dmg = hit == null ? null : hit.dmg;
    const subDmg = hit == null ? 0 : hit.subDmg; // 反対ステ(atk)由来サブダメ。着弾まで弾に載せて運ぶ
    const crit = hit == null ? false : hit.crit;
    if (!this.ensureWfx()) { // weapon-fx 未読込時は即着弾でフォールバック (機能は止めない)
      if (dmg != null) this.applyHit(attacker, victim, dmg, o ? o.kb : null, crit, subDmg);
      return;
    }
    const sk = SKILLS.orb;
    const enemySide = this.enemies.indexOf(attacker) >= 0;
    const tex = o ? (enemySide ? o.enemyTex : o.allyTex) : (enemySide ? sk.enemyTex : sk.allyTex);
    const fxType = o ? o.fx : (enemySide ? sk.enemyFx : sk.allyFx);
    const sx = this.worldToScreenX(attacker.worldX);
    const sy = SPRITE_BASELINE_Y - attacker.cfg.headHeight * attacker.scale * 0.55;
    // 魔法弾(magic_orb・属性色)があればそれで飛ばす。無ければ従来の WeaponFX 星弾。
    const orbKey = this.magicFxKey('orb', attacker.element);
    let b, magicEl = null;
    if (orbKey && this.anims.exists(orbKey)) {
      b = this.add.sprite(sx, sy, 'fx_' + orbKey).setDepth(45).setScale(MAGIC_ORB_SCALE * (o && o.scale ? o.scale / (sk.bulletScale || 1) : 1));
      b.play(orbKey);
      if (enemySide) b.setFlipX(true); // 敵は左向きに飛ぶ
      magicEl = attacker.element || 'neutral';
    } else {
      b = this.add.image(sx, sy, tex).setDepth(45);
      window.WeaponFX.animateStarBullet(this, b, o ? o.scale : sk.bulletScale); // 小さめに脈動・回転
      b._fxType = fxType;
    }
    if (!this.bullets) this.bullets = [];
    this.bullets.push({
      spr: b, attacker, target: victim, dmg, subDmg, fxType, crit, magicEl, // crit=着弾時にクリ表示 / subDmg=着弾時に合算 / magicEl=魔法弾の属性
      speed: o ? o.speed : sk.projSpeed, hitR: o ? o.hitR : sk.hitR, life: o ? o.life : sk.life,
      kb: o ? o.kb : null, // 着弾時のノックバック上書き (null=技の既定 kb)
    });
  }

  // 弾の飛翔・命中・破棄。命中したらダメージ＋着弾エフェクト。画面外/寿命/対象消滅で破棄。
  updateBullets(dt) {
    if (!this.bullets || !this.bullets.length) return;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const o = this.bullets[i];
      o.life -= dt;
      const t = o.target;
      const alive = t && t.hp > 0 && (t === this.player || this.enemies.indexOf(t) >= 0 || this.allies.indexOf(t) >= 0);
      if (alive) {
        const tx = this.worldToScreenX(t.worldX);
        const ty = SPRITE_BASELINE_Y - t.cfg.headHeight * t.scale * 0.5;
        const dx = tx - o.spr.x, dy = ty - o.spr.y;
        const d = Math.hypot(dx, dy) || 1;
        const step = o.speed * dt;
        if (d <= o.hitR || d <= step) {
          if (o.magicEl) this.spawnMagicNova(tx, ty, o.magicEl); // 魔法弾=属性novaで着弾
          else window.WeaponFX.spawnHitEffect(this, tx, ty, o.fxType);
          if (o.dmg != null && t.hp > 0) this.applyHit(o.attacker, t, o.dmg, o.kb, o.crit, o.subDmg);
          o.spr.destroy();
          this.bullets.splice(i, 1);
          continue;
        }
        o.spr.x += (dx / d) * step;
        o.spr.y += (dy / d) * step;
      }
      if (!alive || o.life <= 0 || o.spr.x < -40 || o.spr.x > VIEW_W + 40) {
        if (o.magicEl) this.spawnMagicNova(o.spr.x, o.spr.y, o.magicEl); // 魔法弾は属性novaで消える
        else if (window.WeaponFX) window.WeaponFX.spawnHitEffect(this, o.spr.x, o.spr.y, o.fxType);
        o.spr.destroy();
        this.bullets.splice(i, 1);
      }
    }
  }

  clearBullets() {
    if (!this.bullets) return;
    for (const o of this.bullets) o.spr.destroy();
    this.bullets = [];
  }

  // field(設置): 設置者の前エリアを置き換え、効果エリアを1つ生成する。
  // heal=オーナー側の塊の中心(味方付近)、slow=相手側(前方/ターゲット)に置く。
  placeField(attacker) {
    if (!this.fields) this.fields = [];
    const kind = attacker.fieldKind; // 'heal' | 'slow'
    const cfg = FIELD[kind];
    const enemySide = this.enemies.indexOf(attacker) >= 0;
    let cx;
    if (kind === 'heal') {
      // 味方(オーナー側)が乗る位置。味方側は隊列中心(プレイヤー)、敵側は自分の足元。
      cx = enemySide ? attacker.worldX : this.player.worldX;
    } else {
      // 鈍足は相手のいる前方へ。ターゲットがいればその位置、無ければ自分の前方。
      const t = attacker.target;
      cx = t && this.fieldTargetAlive(t) ? t.worldX : attacker.worldX + attacker.facing * FIELD.slowAheadX;
    }
    // パッシブ反映: 慈雨(grace)=回復量↑ / 蝕み(erode)=鈍足エリアの持続↑。
    // さらに ちりょう★3 = 回復エリアの持続・範囲を延長 (設置者のフラグで上書き)。
    const PD = window.Collection && window.Collection.PASSIVE_DEFS;
    const graceT3 = kind === 'heal' && attacker.t3 && attacker.t3.grace && PD ? PD.grace.t3 : null;
    const erodeMul = kind === 'slow' ? (attacker.erodeMul || 1) : 1;
    const dur = cfg.duration * erodeMul * (graceT3 ? graceT3.durMul : 1);
    const radius = cfg.radius * (graceT3 ? graceT3.radiusMul : 1);
    // 仮表示: 地面に楕円(塗り＋外周リングで境界をはっきり)。回復=ミント/鈍足=紫。
    const gfx = this.add
      .ellipse(this.worldToScreenX(cx), SPRITE_BASELINE_Y - 2, radius * 2, FIELD.bandH, cfg.color, cfg.fillAlpha)
      .setStrokeStyle(FIELD.ringW, cfg.ring, cfg.ringAlpha)
      .setDepth(FIELD.depth);
    const f = {
      x: cx, kind, enemySide, radius: radius, life: dur, maxLife: dur, gfx,
      hps: FIELD.heal.hps * (kind === 'heal' ? (attacker.graceMul || 1) : 1), // 回復エリアの毎秒回復量
    };
    attacker.activeField = f; // 設置者は同時に1つだけ (消えるまで再設置しない)
    this.fields.push(f);
    this.attachFieldFx(f); // 地面ゾーンの詳細表示を重ねる(あれば楕円と差し替え)
  }

  fieldTargetAlive(t) {
    return t && t.hp > 0 && (t === this.player || this.enemies.indexOf(t) >= 0 || this.allies.indexOf(t) >= 0);
  }

  // 毎フレーム: エリアの寿命管理・表示更新・効果適用 (回復/鈍足)。鈍足は slowMul に反映。
  // 先に全ユニットの slowMul を1へリセットしてから、鈍足エリアの範囲内だけ下げる。
  updateFields(dt) {
    const units = this.actors().concat(this.enemies);
    for (const u of units) if (u) u.slowMul = 1; // まず通常速度へ
    // slow(氷・第3段-B3): 時限slowを slowMul へ相乗り(field slow と同じ変数・min でより遅い方が採用)。
    // リセット直後に置くことで、この後 stepBattle の移動/CT計算が確実に読む(順序が命)。field 無しでも効く。
    for (const u of units) if (u && u.statuses && u.statuses.slow) u.slowMul = Math.min(u.slowMul, u.statuses.slow.mag);
    if (!this.fields || !this.fields.length) return;
    for (let i = this.fields.length - 1; i >= 0; i--) {
      const f = this.fields[i];
      f.life -= dt;
      if (f.life <= 0) { f.gfx.destroy(); if (f.fx) f.fx.destroy(); this.fields.splice(i, 1); continue; }
      // 表示: カメラ追従で画面X更新、終了間際はフェード (塗り/リングの基準alphaに乗算)
      f.gfx.x = this.worldToScreenX(f.x);
      f.gfx.setAlpha(Math.min(1, f.life / 0.6));
      if (f.fx) { f.fx.x = this.worldToScreenX(f.x); f.fx.setAlpha(Math.min(1, f.life / 0.6)); }
      // 効果対象: heal=オーナー側 / slow=相手側
      const ownerAllies = !f.enemySide;
      const heroes = this.actors();
      let pool;
      if (f.kind === 'heal') pool = ownerAllies ? heroes : this.enemies;
      else pool = ownerAllies ? this.enemies : heroes; // slow は相手側
      for (const u of pool) {
        if (!u || u.hp <= 0) continue;
        if (Math.abs(u.worldX - f.x) > f.radius) continue;
        if (f.kind === 'heal') u.hp = Math.min(u.maxHp, u.hp + (f.hps != null ? f.hps : FIELD.heal.hps) * dt);
        else u.slowMul = Math.min(u.slowMul, f.slowMul != null ? f.slowMul : FIELD.slow.mul); // 範囲内は鈍足
      }
    }
  }

  clearFields() {
    if (this.fields) { for (const f of this.fields) { f.gfx.destroy(); if (f.fx) f.fx.destroy(); } this.fields = []; }
    for (const u of this.actors().concat(this.enemies)) if (u) { u.activeField = null; u.slowMul = 1; u.statuses = {}; u.vulnerableTimer = 0; u.vulnerableMul = 1; }
  }

  // ult持ちの大技タイマー。戻り値 true = 溜め中/発動した(=この frame は通常攻撃を止める)。
  // false = 平常運転(=近接で戦ってよい)。ultCd は常に進み、明けたら溜め→発動。
  tickUlt(unit, dt) {
    const s = unit.slowMul || 1;
    if (unit.ultWindup > 0) {
      unit.ultWindup -= dt * s;
      if (unit.ultWindup <= 0) { this.castUlt(unit); unit.ultCd = unit.ultCdMax; }
      return true; // 溜め中は通常攻撃しない (多重発動も防ぐ)
    }
    unit.ultCd -= dt * s;
    if (unit.ultCd <= 0 && this.ultHasTarget(unit)) {
      this.startUltWindup(unit);
      return true;
    }
    return false;
  }

  // 大技を撃つ価値があるか (範囲に巻き込める相手がいるか)。空撃ち防止。
  ultHasTarget(caster) {
    const enemySide = this.enemies.indexOf(caster) >= 0;
    const pool = enemySide ? this.actors() : this.enemies;
    const def = caster.uniqueSkill || ULT;
    const reach = Math.min(def.radius || ULT.radius, ULT_MAX_RADIUS) + (def.aheadX || ULT.aheadX);
    for (const v of pool) if (v && v.hp > 0 && Math.abs(v.worldX - caster.worldX) <= reach) return true;
    return false;
  }

  // 溜め(予備動作)開始: 少し引いてタメ、足元に膨らむチャージ表示を出す。
  startUltWindup(unit) {
    unit.ultWindup = (unit.uniqueSkill && unit.uniqueSkill.windup) || ULT.windup;
    this.startLunge(unit, -ULT.windupLunge); // 引き(アンティシペーション)
    this.triggerAttackMotion(unit);
    const enemySide = this.enemies.indexOf(unit) >= 0;
    const c = enemySide ? ULT.enemyColor : ULT.color;
    const sx = this.worldToScreenX(unit.worldX);
    const sy = SPRITE_BASELINE_Y - unit.cfg.headHeight * unit.scale * 0.5;
    const ch = this.add.ellipse(sx, sy, 12, 12, c, 0.5).setStrokeStyle(2, c, 0.95).setDepth(46);
    this.tweens.add({ targets: ch, scaleX: 3.2, scaleY: 3.2, alpha: 0, duration: ULT.windup * 1000, onComplete: () => ch.destroy() });
  }

  // 大技発動: 前方範囲(円)に高威力。範囲内の相手を全員巻き込む。演出は一発で破棄。
  // 固有技の発動エントリ (tickUlt から呼ばれる)。def.kind で効果を分岐する。
  //   'elemental' = 属性連動技(A系。casterのelementで属性が変わる) / 既定 'aoe' = 器の物理AoE。
  castUlt(caster) {
    const def = caster.uniqueSkill || ULT;
    if (def.kind === 'elemental') { this.castElementalSkill(caster, def); return; } // A系(属性連動・技-1)
    if (def.kind === 'multi_breath') { this.castMultiBreath(caster, def); return; } // 看板(hydra): 多頭同時ブレス
    if (def.kind === 'heal') { this.castHealArea(caster, def); return; }     // B系支援: 範囲回復(angel/sweets)
    if (def.kind === 'buffDef') { this.castBuffDef(caster, def); return; }   // B系支援: 味方defバフ(crystal)
    if (def.kind === 'debuff') { this.castDebuffArea(caster, def); return; } // B系制御: 敵slow(ghost)
    if (def.kind === 'field') { this.castTempField(caster, def); return; }   // B系制御: 鈍足/DoT雲(plant/spore)
    // 既定 'aoe': 攻撃/タンク系(beast/demon/undead/insect/golem・技-2)＋器placeholder。威力ルートは def.magic/role。
    const useMagic = def.magic != null ? def.magic : (caster.role === 'magic' || caster.skill === 'orb');
    this.castAoE(caster, def, useMagic);
  }

  // 支援側の対象プール(味方対象): caster が敵側(ボス)なら enemies、味方側なら actors(味方+主人公)。
  uniqueAllyPool(caster) { return this.enemies.indexOf(caster) >= 0 ? this.enemies.slice() : this.actors(); }
  // 制御側の対象プール(相手対象): caster が敵側なら actors、味方側なら enemies。
  uniqueFoePool(caster) { return this.enemies.indexOf(caster) >= 0 ? this.actors() : this.enemies.slice(); }
  // 固有技の範囲中心X: ターゲット生存ならその位置、居なければ前方 aheadX。
  uniqueCenterX(caster, def) {
    const t = caster.target;
    return t && this.fieldTargetAlive(t) ? t.worldX : caster.worldX + caster.facing * (def.aheadX || 0);
  }

  // B系支援(技-2): 範囲の味方を回復(angel=大/sweets=小)。回復量=対象maxHp×healFrac×graceMul(慈雨連動)。攻撃はしない。
  castHealArea(caster, def) {
    const radius = Math.min(def.radius || 120, ULT_MAX_RADIUS), cx = caster.worldX; // 味方は自分周辺
    this.spawnUniqueFx(cx, 'holy', radius, this.enemies.indexOf(caster) >= 0, def.fx); // 回復=聖光エフェクト
    for (const u of this.uniqueAllyPool(caster)) {
      if (!u || u.hp <= 0) continue;
      if (!def.allTargets && Math.abs(u.worldX - cx) > radius) continue; // allTargets=範囲無視で全味方(seraphim)
      const heal = Math.max(1, Math.round(u.maxHp * (def.healFrac || 0.1) * (caster.graceMul || 1)));
      u.hp = Math.min(u.maxHp, u.hp + heal);
      if (def.buffMul) { u.vulnerableTimer = def.buffDur || 5; u.vulnerableMul = def.buffMul; } // seraphim: 回復に一時バフ(被ダメ減)を併せる
      this.flash(u.sprite, 0x5effc0); // 回復=ミント
      this.spawnUnitFx(u, 'heal', 900); // 回復エフェクト(緑の粒＋プラス)
    }
  }

  // B系支援(技-2): 範囲の味方に一時的な防御バフ(vulnerableMul<1=被ダメ減。crystal)。攻撃はしない。
  castBuffDef(caster, def) {
    const radius = Math.min(def.radius || 130, ULT_MAX_RADIUS), cx = caster.worldX;
    this.spawnUniqueFx(cx, 'holy', radius, this.enemies.indexOf(caster) >= 0, def.fx); // 防御バフ=聖光エフェクト
    for (const u of this.uniqueAllyPool(caster)) {
      if (!u || u.hp <= 0 || Math.abs(u.worldX - cx) > radius) continue;
      u.vulnerableTimer = def.dur || 4; u.vulnerableMul = def.mul || 0.6; // 被ダメ×mul(<1)
      this.flash(u.sprite, 0x6ab0ff); // 青=防御
      this.spawnUnitFx(u, 'shield', 1100); // 防御バフ=シールド膜
    }
  }

  // B系制御(技-2): 範囲の敵に slow 付与(ghost=鈍足特化)。def.dmgMul があれば薄いダメージも。
  castDebuffArea(caster, def) {
    const radius = Math.min(def.radius || 100, ULT_MAX_RADIUS), cx = this.uniqueCenterX(caster, def);
    this.spawnUniqueFx(cx, caster.element, radius, this.enemies.indexOf(caster) >= 0, def.fx); // 制御=個体属性エフェクト(ghost=氷等)
    for (const u of this.uniqueFoePool(caster)) {
      if (!u || u.hp <= 0 || Math.abs(u.worldX - cx) > radius) continue;
      if (def.statuses) { for (const s of def.statuses) this.applyStatus(u, s.key, s.dur, s.mag); } // 複数状態異常盛り(oldone=slow+mres+burn)
      else this.applyStatus(u, 'slow', def.slowDur || 3, def.slowMag || 0.5);
      if (def.dmgMul) { const hit = this.computeHit(caster, u, { magic: false, mul: def.dmgMul }); if (hit) this.applyHit(caster, u, hit.dmg, null, hit.crit, hit.subDmg); }
      else this.flash(u.sprite, 0xb060e0); // 紫=鈍足(ダメージ無しでも反応)
    }
  }

  // B系制御(技-2): 鈍足雲を設置(可視・持続)＋設置時に範囲内の敵へ burn(DoT)付与。plant=拘束(強slow弱DoT)/spore=毒(弱slow強DoT)。
  castTempField(caster, def) {
    const radius = Math.min(def.radius || 90, ULT_MAX_RADIUS), cx = this.uniqueCenterX(caster, def);
    const ownerAllies = this.enemies.indexOf(caster) < 0;
    this.spawnTempField(cx, radius, def.dur || 4, def.slowMag || 0.5, ownerAllies); // 鈍足雲(既存fields流用・自動消滅)
    for (const u of this.uniqueFoePool(caster)) {
      if (!u || u.hp <= 0 || Math.abs(u.worldX - cx) > radius) continue;
      if (def.burn) this.applyStatus(u, def.burn.key || 'burn', def.burn.dur, def.burn.mag); // DoTは burn status が継続処理
    }
  }

  // 属性連動技(技-1・A系): caster の element に応じた属性で範囲攻撃。属性ダメージ(subMul/相性/貫通)と
  // 状態異常(fire→burn / ice→slow / holy→mres / neutral・雷・闇=状態異常なし)は computeHit/applyHit が
  // caster.element から ELEMENT_DEFS を引いて自動で乗せる(属性を足せば技側は不変)。威力ルートは skillType/role 準拠
  // (magic家系=magic vs magicRes、それ以外=atk vs def)。def.magic で強制上書き可(ブレス等)。
  castElementalSkill(caster, def) {
    const useMagic = def.magic != null ? def.magic : (caster.role === 'magic' || caster.skill === 'orb');
    this.castAoE(caster, def, useMagic);
  }

  // 前方円AoE: 範囲内の相手に computeHit+applyHit。属性サブ/相性/貫通(computeHit)・状態異常/KB(applyHit)は
  // caster.element から自動で乗る。useMagic=魔法ルート(main=magic vs magicRes)。共通処理(器/属性連動が流用)。
  // オプション def パラメータ(技-2 B系攻撃/タンクが使用。A系/器は未指定で無効):
  //   forceElement=攻撃属性を一時上書き(demon=dark貫通) / kb=強ノックバック(kbOverride) / status={key,dur,mag}=固定付与(undead=burn強) /
  //   selfHpFrac=発動後の自傷(HP消費・下限1で自滅しない) / selfVuln={dur,mul}=発動後の自己被ダメ乗算(>1無防備/<1防御バフ)。
  // centerX(省略時=ターゲット/前方) と hitSet(多段発動で同一敵の重複ヒットを防ぐ)は看板技(multi_breath)用の任意引数。
  castAoE(caster, def, useMagic, centerX, hitSet) {
    const aheadX = def.aheadX || ULT.aheadX, radius = Math.min(def.radius || ULT.radius, ULT_MAX_RADIUS), dmgMul = def.dmgMul || ULT.dmgMul;
    this.startLunge(caster, ULT.castLunge); // 踏み込み
    const enemySide = this.enemies.indexOf(caster) >= 0;
    const t = caster.target;
    const cx = centerX != null ? centerX : (t && this.fieldTargetAlive(t) ? t.worldX : caster.worldX + caster.facing * aheadX);
    this.spawnUniqueFx(cx, def.forceElement || caster.element, radius, enemySide, def.fx); // 攻撃AoE=攻撃属性のバースト(demon等はforceElement)
    const savedEl = caster.element;
    if (def.forceElement) caster.element = def.forceElement; // demon等: 技固定の攻撃属性(貫通/状態異常)を computeHit/applyHit に効かせる
    const pool = (enemySide ? this.actors() : this.enemies).slice();
    for (const v of pool) {
      if (!v || v.hp <= 0) continue;
      if (hitSet && hitSet.has(v)) continue; // 多段発動: 既に当てた敵はスキップ(重複ヒットで過剰にしない)
      if (Math.abs(v.worldX - cx) > radius) continue;
      const hit = this.computeHit(caster, v, { magic: !!useMagic, mul: dmgMul });
      if (hit == null) continue; // debug無敵プレイヤー
      this.applyHit(caster, v, hit.dmg, def.kb != null ? def.kb : null, hit.crit, hit.subDmg); // def.kb で強KB上書き可。属性状態異常は applyHit が付与
      if (def.status) this.applyStatus(v, def.status.key, def.status.dur, def.status.mag); // 技固定の状態異常(undead=burn強 等)
      if (hitSet) hitSet.add(v);
    }
    if (def.forceElement) caster.element = savedEl; // 属性を戻す
    // 発動後の自己トレードオフ: 自傷(HP消費・下限1で自滅しない) / 一時的な被ダメ乗算(無防備 or 防御バフ)。
    if (def.selfHpFrac && caster.maxHp) caster.hp = Math.max(1, caster.hp - Math.round(caster.maxHp * def.selfHpFrac));
    if (def.selfVuln) { caster.vulnerableTimer = def.selfVuln.dur; caster.vulnerableMul = def.selfVuln.mul; }
  }

  // 看板(hydra): 多頭同時ブレス。個体elementの属性AoEを前方の複数ゾーンへ同時発動(1Dなので距離違いで表現)。
  // hitSet を共有して同じ敵に重複ヒットさせない(広く薙ぐが過剰火力にしない)。
  castMultiBreath(caster, def) {
    const useMagic = def.magic != null ? def.magic : (caster.role === 'magic' || caster.skill === 'orb');
    const base = caster.worldX, hitSet = new Set();
    const offs = def.offsets || [70, 140, 210];
    for (const off of offs) this.castAoE(caster, def, useMagic, base + caster.facing * off, hitSet);
  }

  // 大技の見せ場: 広がるリング＋フラッシュ＋weapon-fxの派手な着弾。すべて tween で自動破棄。
  spawnUltBurst(x, y, enemySide) {
    const c = enemySide ? ULT.enemyColor : ULT.color;
    const ring = this.add.ellipse(x, y, ULT.radius * 1.3, ULT.radius * 0.5, c, 0).setStrokeStyle(3, c, 0.95).setDepth(46);
    this.tweens.add({ targets: ring, scaleX: 1.8, scaleY: 1.8, alpha: 0, duration: 420, ease: 'Quad.Out', onComplete: () => ring.destroy() });
    const flash = this.add.ellipse(x, y, ULT.radius * 1.1, ULT.radius * 0.42, c, 0.32).setDepth(45);
    this.tweens.add({ targets: flash, scaleX: 1.5, scaleY: 1.5, alpha: 0, duration: 300, onComplete: () => flash.destroy() });
    if (this.ensureWfx()) window.WeaponFX.spawnHitEffect(this, x, y, enemySide ? 'galaxy' : 'breaker');
    AttackFx.shock(this, x, y, { scale: 3 });
  }

  // 固有技の属性エフェクトのアニメを登録 (テクスチャは preload 済み。未ロードならスキップ)。
  buildUniqueFxAnims() {
    for (const el of ['fire', 'ice', 'thunder', 'dark', 'holy']) {
      const key = 'unique_' + el;
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key, { start: 0, end: 11 }), frameRate: 28, repeat: 0, hideOnComplete: true });
    }
    // 大技の作り直し版: ゆっくりめ(18fps)で1回再生。メテオ/連撃×6属性=12種。
    for (const key of ['ult_fire_meteor', 'ult_fire_combo', 'ult_ice_meteor', 'ult_ice_combo', 'ult_thunder_meteor', 'ult_thunder_combo', 'ult_dark_meteor', 'ult_dark_combo', 'ult_holy_meteor', 'ult_holy_combo', 'ult_neutral_meteor', 'ult_neutral_combo']) {
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key), frameRate: 18, repeat: 0, hideOnComplete: true });
    }
    // 汎用ヒット(打撃)エフェクト
    if (!this.anims.exists('hit_v1') && this.textures.exists('fx_hit_v1')) {
      this.anims.create({ key: 'hit_v1', frames: this.anims.generateFrameNumbers('fx_hit_v1', { start: 0, end: 8 }), frameRate: 34, repeat: 0, hideOnComplete: true });
    }
    // 近接ヒットの別種 (1回再生・フレーム数はシート依存で自動検出)
    for (const key of ['hit_flash', 'hit_spark', 'hit_ring', 'hit_slash', 'hit_star']) {
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key), frameRate: 30, repeat: 0, hideOnComplete: true });
    }
    // 状態異常オーバーレイ (ループ・ゆっくりめ)。フレーム数はシート依存なので自動検出。
    for (const key of ['status_burn', 'status_freeze', 'status_shock', 'status_poison', 'status_weaken', 'status_vulnerable']) {
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key), frameRate: 12, repeat: -1 });
    }
    // 戦闘フィードバック (1回再生・再生後破棄)
    for (const key of ['critical', 'ko']) {
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key), frameRate: 26, repeat: 0, hideOnComplete: true });
    }
    // 魔法弾: orb=飛翔中ループ / nova=着弾1回。属性別に登録。
    for (const el of ['', '_fire', '_ice', '_thunder', '_dark', '_holy']) {
      const ok = 'magic_orb' + el, nk = 'magic_nova' + el;
      if (!this.anims.exists(ok) && this.textures.exists('fx_' + ok))
        this.anims.create({ key: ok, frames: this.anims.generateFrameNumbers('fx_' + ok), frameRate: 14, repeat: -1 });
      if (!this.anims.exists(nk) && this.textures.exists('fx_' + nk))
        this.anims.create({ key: nk, frames: this.anims.generateFrameNumbers('fx_' + nk), frameRate: 24, repeat: 0, hideOnComplete: true });
    }
    // 支援・レベルアップ・勝利 (ループ登録・演出側で一定時間後に破棄) / フィールド(ループ)
    for (const key of ['heal', 'shield', 'levelup', 'victory', 'field_heal', 'field_slow']) {
      if (this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
      this.anims.create({ key, frames: this.anims.generateFrameNumbers('fx_' + key), frameRate: 13, repeat: -1 });
    }
  }

  // 一定時間だけ本体に重ねて演出(回復/シールド/レベルアップ等の一過性)。ループを timed 破棄。
  spawnUnitFx(unit, key, ms, scale) {
    if (!unit || unit.hp <= 0 || !this.anims.exists(key)) return;
    const spr = this.add.sprite(this.worldToScreenX(unit.worldX), SPRITE_BASELINE_Y, 'fx_' + key)
      .setOrigin(0.5, 1).setScale((scale || 1) * (unit.scale || 1)).setDepth((unit.sprite ? unit.sprite.depth : 40) + 1);
    spr.play(key);
    this.time.delayedCall(ms || 900, () => spr.destroy());
  }

  // フィールド(heal/slow)に地面ゾーンのループ表示を付ける。既存の楕円は隠して差し替え。
  attachFieldFx(f) {
    const key = f.kind === 'heal' ? 'field_heal' : 'field_slow';
    if (!this.anims.exists(key)) return; // シート未読込なら従来の楕円のまま
    if (f.gfx) f.gfx.setVisible(false);
    const scale = Math.max(0.5, (f.radius * 2) / 80); // 96pxシートの楕円幅≈80pxを実半径に合わせる
    const spr = this.add.sprite(this.worldToScreenX(f.x), SPRITE_BASELINE_Y - 2 - 12 * scale, 'fx_' + key)
      .setOrigin(0.5, 0.5).setScale(scale).setDepth(FIELD.depth);
    spr.play(key);
    f.fx = spr; f._fxScale = scale;
  }

  // attacker.element から magic_<base>_<el> のキーを解決。属性シートが無ければ無属性(アーケイン)、それも無ければ null。
  magicFxKey(base, element) {
    const el = element && element !== 'neutral' ? element : null;
    const withEl = 'magic_' + base + (el ? '_' + el : '');
    if (this.textures.exists('fx_' + withEl)) return withEl;
    if (this.textures.exists('fx_magic_' + base)) return 'magic_' + base;
    return null;
  }

  // 魔法着弾(nova)を1回再生。無ければ WeaponFX にフォールバック。
  spawnMagicNova(x, y, element) {
    const key = this.magicFxKey('nova', element);
    if (!key || !this.anims.exists(key)) { if (window.WeaponFX) window.WeaponFX.spawnHitEffect(this, x, y, 'breaker'); return; }
    const spr = this.add.sprite(x, y, 'fx_' + key).setDepth(46).setScale(MAGIC_NOVA_SCALE);
    spr.play(key); spr.once('animationcomplete', () => spr.destroy());
  }

  // 会心(クリティカル)の一撃演出を被弾体の中心で1回再生。applyHit の crit 時に呼ぶ。
  spawnCritFx(victim) {
    if (!victim || !this.anims.exists('critical')) return;
    const x = this.worldToScreenX(victim.worldX);
    const y = SPRITE_BASELINE_Y - (victim.cfg && victim.cfg.headHeight ? victim.cfg.headHeight : 28) * (victim.scale || 1) * 0.5;
    const spr = this.add.sprite(x, y, 'fx_critical').setDepth(48).setScale(1.5);
    spr.play('critical'); spr.once('animationcomplete', () => spr.destroy());
  }

  // 撃破のポフッ演出を撃破体の位置で1回再生。onDefeated(敵)から呼ぶ。
  spawnKoFx(victim) {
    if (!victim || !this.anims.exists('ko')) return;
    const x = this.worldToScreenX(victim.worldX);
    const y = SPRITE_BASELINE_Y - (victim.cfg && victim.cfg.headHeight ? victim.cfg.headHeight : 24) * (victim.scale || 1) * 0.45;
    const spr = this.add.sprite(x, y, 'fx_ko').setDepth(48).setScale(1.5);
    spr.play('ko'); spr.once('animationcomplete', () => spr.destroy());
  }

  // 状態異常オーバーレイの追従表示。付与中の状態に対応するループを本体に重ね、解除で消す。
  // game の statuses(burn/slow/mres) と vulnerableTimer を各シートへ対応付け。
  tickStatusFx() {
    const units = this.actors().concat(this.enemies);
    for (const u of units) {
      if (!u) continue;
      if (!u.statusFx) u.statusFx = {};
      const active = {};
      if (u.statuses) {
        if (u.statuses.burn) active.status_burn = 1;
        if (u.statuses.slow) active.status_freeze = 1;
        if (u.statuses.mres) active.status_weaken = 1;
      }
      if (u.vulnerableTimer > 0 && u.vulnerableMul > 1) active.status_vulnerable = 1;
      for (const key in u.statusFx) {                 // 解除された/退場したものを消す
        if (!active[key] || u.hp <= 0) { u.statusFx[key].destroy(); delete u.statusFx[key]; }
      }
      for (const key in active) {                      // 付与中のものを生成・追従
        let spr = u.statusFx[key];
        if (!spr) {
          if (!this.anims.exists(key) || !this.textures.exists('fx_' + key)) continue;
          spr = this.add.sprite(0, SPRITE_BASELINE_Y, 'fx_' + key).setOrigin(0.5, 1).setScale(u.scale || 1);
          spr.play(key);
          u.statusFx[key] = spr;
        }
        spr.x = this.worldToScreenX(u.worldX);
        spr.setDepth((u.sprite ? u.sprite.depth : 0) + 1);
        spr.setVisible(this.isOnScreen(u) && u.hp > 0);
      }
    }
  }

  // 汎用ヒット(打撃)エフェクトを接触点で再生。近接命中(spawnAttackFx)から呼ぶ。
  spawnHitFx(x, y, key, scale) {
    key = key && this.anims.exists(key) ? key : 'hit_v1';
    if (!this.anims.exists(key)) return;
    const sc = scale != null ? scale : (key === 'hit_v1' ? HIT_FX_SCALE : HIT_VARIANT_SCALE);
    const spr = this.add.sprite(x, y, 'fx_' + key).setDepth(46).setScale(sc);
    spr.play(key);
    spr.once('animationcomplete', () => spr.destroy());
  }

  // 固有技のエフェクト: element × fxKind(meteor/combo)の大技バーストを cast 位置で再生。radius で大きさを合わせる。
  // 全属性がメテオ/連撃の両方を持つ。fxKind はスキル定義 def.fx 由来(既定=meteor)。未登録時のみ従来リングにフォールバック。
  spawnUniqueFx(worldX, element, radius, enemySide, fxKind) {
    const sx = this.worldToScreenX(worldX), sy = SPRITE_BASELINE_Y - 20;
    const el = element || 'neutral';
    const kind = fxKind === 'combo' ? 'combo' : 'meteor';
    const big = 'ult_' + el + '_' + kind;
    if (this.anims.exists(big)) { this.spawnBigUltFx(worldX, big, radius); return; }
    const key = 'unique_' + element;
    if (element && this.anims.exists(key)) {
      const scale = Phaser.Math.Clamp((radius || 96) / 34, 1, 5);
      const spr = this.add.sprite(sx, sy, 'fx_' + key).setDepth(46).setScale(scale);
      spr.play(key);
      spr.once('animationcomplete', () => spr.destroy());
    } else {
      this.spawnUltBurst(sx, sy, enemySide); // neutral 等: 従来のゴールド/紫リング
    }
  }

  // 大技(作り直し版)の再生: 128pxフレームの地面ライン(y=84)を足元(baseline)へ合わせ、
  // スキルの radius(=当たり判定の片側幅)に合わせてスケール。着弾は接地・トレイルは上空へ伸びる。
  // バーストのアートはフレーム端(中心±64px)まで広がるので、scale=radius/64 で「見た目の到達 ≒ 判定±radius」に一致。
  // 上限3.5 は最大 radius220(yamidra 全画面級)を許容。下限0.9 は極小技の見栄え確保。
  spawnBigUltFx(worldX, key, radius) {
    if (!this.anims.exists(key)) return;
    const x = this.worldToScreenX(worldX);
    const spr = this.add.sprite(x, SPRITE_BASELINE_Y, 'fx_' + key)
      .setDepth(46).setOrigin(0.5, 84 / 128).setScale(Phaser.Math.Clamp((radius || 96) / 64, 0.9, 3.5));
    spr.play(key);
    spr.once('animationcomplete', () => spr.destroy());
  }

  // Choose a random attack motion for the attacker and time it to the attack
  // pace. desiredAnim() then shows it for attackTime seconds; updateUnitAnim()
  // plays it stretched to attackDurationMs. No-op for units without attack art.
  triggerAttackMotion(attacker) {
    const a = attacker.cfg.anims;
    const opts = [];
    if (a.attack) opts.push('attack');
    if (a.attack2) opts.push('attack2');
    if (!opts.length) return;
    const ms = Phaser.Math.Clamp(
      attacker.interval * 1000 * ATTACK_ANIM.fraction,
      ATTACK_ANIM.minMs,
      ATTACK_ANIM.maxMs
    );
    attacker.attackAnim = opts[(Math.random() * opts.length) | 0];
    attacker.attackDurationMs = ms;
    attacker.attackTime = ms / 1000;
    attacker.loop = null; // force the swing to (re)start this frame
  }

  // Spawn the hit effect at the contact point on the victim's near side (the
  // side facing the attacker). The player's punch is flashy; the enemy's is a
  // subdued little impact. Screen-space, short-lived, no effect on combat.
  spawnAttackFx(attacker, victim) {
    const contactWorldX = victim.worldX - attacker.facing * 14; // near side
    const x = this.worldToScreenX(contactWorldX);
    const y = SPRITE_BASELINE_Y - victim.cfg.headHeight * victim.scale * 0.5; // chest height
    this.spawnHitFx(x, y, attacker.hitFx || HIT_DEFAULT); // キャラ(family)別に割り当てた近接ヒット
  }

  // Small "+N カケラ" pop that floats up and fades where the foe fell.
  // 欠片のドット演出(こぼれるジェム＋きらめき)を添えてから数量テキストを出す。
  spawnShardPopup(x, y, amount) {
    if (window.TreasureFx && window.TreasureFx.shardPop) window.TreasureFx.shardPop(this, x, y, { color: '#ffd24b' });
    const t = this.add
      .text(x, y, '+' + amount + ' カケラ', {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '14px',
        color: '#ffd24b',
        fontStyle: 'bold',
        stroke: '#0d2229',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(40);
    this.tweens.add({
      targets: t,
      y: y - 26,
      alpha: 0,
      duration: 800,
      ease: 'Quad.Out',
      onComplete: () => t.destroy(),
    });
  }

  // 個体がレベルアップした仲間ユニットの戦闘ステータスを再計算 (HP/攻撃)。レベルで
  // statsOf が伸びる。レベルアップ時は全回復し、LV UP 演出を出す。
  refreshAllyLevel(uid) {
    const ally = this.allies.find((a) => a.uid === uid);
    const ind = window.Collection.indByUid(uid);
    if (!ally || !ind) return;
    const ns = this.allyStatsFor(ind); // statsOf(level) ベース → 戦闘ステータスが成長
    ally.maxHp = ns.maxHp;
    ally.atk = ns.atk;
    ally.def = ns.def;
    ally.magic = ns.magic;
    ally.magicRes = ns.magicRes;
    ally.critRate = ns.critRate;
    ally.critDmg = ns.critDmg;
    ally.erodeMul = ns.erodeMul; ally.graceMul = ns.graceMul; ally.greedMul = ns.greedMul;
    ally.t3 = ns.tier3 || {};
    ally.t4 = ns.tier4 || {};
    ally.baseInterval = ns.cooldown;
    ally.hp = ns.maxHp; // レベルアップで全回復
    this.spawnLevelPopup(ally);
    this.spawnUnitFx(ally, 'levelup', 1000); // レベルアップ演出(立ち上る金＋星)
  }

  // 装備の経験値変換から呼ぶ (DOMメニュー側)。敵撃破と同じ流れで編成中の仲間に経験値を分配し、
  // レベルアップした個体の戦闘ステータスを再計算する。バナーで獲得量を知らせる。
  awardEquipmentXp(xp) {
    if (!xp || xp <= 0 || !window.Collection || !window.Collection.awardDeployedExp) return;
    for (const uid of window.Collection.awardDeployedExp(xp)) this.refreshAllyLevel(uid);
    this.showBanner('装備を変換  +' + xp + ' EXP');
  }

  // LV UP の簡易フィードバック (仲間の頭上に短く表示)
  spawnLevelPopup(ally) {
    const x = this.worldToScreenX(ally.worldX);
    const y = SPRITE_BASELINE_Y - ally.cfg.headHeight * ally.scale - 4;
    const t = this.add
      .text(x, y, 'LV UP', {
        fontFamily: 'MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '11px', color: '#9dffd9', fontStyle: 'bold', stroke: '#0d2229', strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(47);
    this.tweens.add({ targets: t, y: y - 22, alpha: 0, duration: 850, ease: 'Quad.Out', onComplete: () => t.destroy() });
  }

  // flashy "〇〇の玉! なかまに!" pop for the rare instant-recruit drop
  spawnOrbPopup(x, y, name) {
    const t = this.add
      .text(x, y - 8, '★ ' + name + 'の玉！ なかまに！', {
        fontFamily: 'Melonano, MPLUSRounded1c, Segoe UI, system-ui, sans-serif',
        fontSize: '17px',
        color: '#fff7c8',
        fontStyle: 'bold',
        stroke: '#4a0d28',
        strokeThickness: 6,
        backgroundColor: 'rgba(24,8,18,0.62)', // 暗いプレートで賑やかな背景から浮かせる
        padding: { x: 8, y: 4 },
      })
      .setOrigin(0.5)
      .setDepth(47)
      .setScale(0.6);
    t.setShadow(0, 2, '#000000', 4, false, true); // 落ち影で更に視認性UP
    this.tweens.add({ targets: t, scale: 1.1, duration: 240, ease: 'Back.Out' });
    this.tweens.add({
      targets: t,
      y: t.y - 34,
      alpha: 0,
      delay: 900,
      duration: 600,
      ease: 'Quad.Out',
      onComplete: () => t.destroy(),
    });
    AttackFx.shock(this, x, SPRITE_BASELINE_Y - 24, { scale: 3 });
  }

  // 編成(プレイヤー＋ダウンしていない仲間)に、指定★3系統を持つ個体がいるか。
  partyHasT3(fam) {
    if (this.player && this.player.t3 && this.player.t3[fam]) return true;
    return !!(this.allies && this.allies.some((a) => a.t3 && a.t3[fam] && !(a.downTimer > 0)));
  }
  partyHasT4(fam) {
    if (this.player && this.player.t4 && this.player.t4[fam]) return true;
    return !!(this.allies && this.allies.some((a) => a.t4 && a.t4[fam] && !(a.downTimer > 0)));
  }

  onDefeated(victim) {
    const ei = this.enemies.indexOf(victim);
    if (ei >= 0) {
      this.spawnKoFx(victim); // 撃破のポフッ演出(敵のみ)
      // foe down: count it, drop a カケラ (or rarely a 玉), remove from the wave
      this.defeated += 1;
      this.stageKills += 1;
      if (!victim.isBoss) this.waveKills += 1; // ウェーブ-1: 現波の撃破数(ボスは波に含めない)。maintainSpawnsが次波/ボスへ進める
      const dropX = this.worldToScreenX(victim.worldX);
      const dropY = SPRITE_BASELINE_Y - victim.cfg.headHeight * victim.scale;
      const foeId = victim.speciesId;
      const foeName = victim.cfg.displayName || foeId;
      if (window.Collection) {
        if (window.Collection.rollOrb() && window.Collection.grantOrb) {
          window.Collection.grantOrb(foeId);
          this.spawnRecruitChest(dropX, dropY, foeId, foeName); // 豪華な宝箱＋欠片＋「〇〇 GET！」
          this.syncParty();
        } else {
          const got = window.Collection.recordDefeat(foeId);
          if (got > 0) this.spawnShardPopup(dropX, dropY, got);
        }
        // ハイラック★3/★4: 編成にいると撃破時 確率で追加ドロップ。★4(ファームオーラ)はより高率。
        const PDg = window.Collection.PASSIVE_DEFS && window.Collection.PASSIVE_DEFS.greed;
        let greedRate = 0;
        if (PDg) {
          if (this.partyHasT3('greed')) greedRate = PDg.t3.extraRate;
          if (this.partyHasT4('greed')) greedRate = Math.max(greedRate, PDg.t4.extraRate);
        }
        if (greedRate > 0 && Math.random() < greedRate && window.Collection.addShards) {
          const extra = window.Collection.addShards(foeId, 1);
          if (extra > 0) this.spawnShardPopup(dropX, dropY - 16, extra);
        }
      }
      this.gainXp(LEVEL.xpPerKill); // 主人公の XP -> level up (raises HP/ATK)
      // 特殊ボーナス敵の撃破ボーナス: 銀=経験値大量 / 金=格上装備ドロップ対象(装備システム待ち)。
      let expMul = 1;
      if (victim.isBonusEnemy) {
        if (victim.bonusType === 'exp') { // 銀: メタルスライム的に経験値を大幅増し
          expMul = BONUS.expMul;
          this.spawnBonusPopup(dropX, dropY - 14, 'EXP ×' + BONUS.expMul + '!', '#9dffd9');
        } else if (victim.bonusType === 'loot' && window.Equipment && window.Equipment.dropFromGold) {
          // 金: 格上装備ドロップ (STEP9-d)。レアリティ抽選を1段上げた装備を複数確定ドロップ。
          this.spawnBonusPopup(dropX, dropY - 14, '格上ドロップ!', '#ffd24b');
          const drops = window.Equipment.dropFromGold({
            dropStats: { atk: victim.atk, def: victim.def, magic: victim.magic, magicRes: victim.magicRes, hp: victim.maxHp },
            stage: this.dropIlvl(), // 難易度オフセット込み(ハード/ヘルは格上ilvl)
          });
          this.spawnEquipChest(dropX, dropY + 2, drops);
        }
      }
      // 編成中の仲間(入手個体)にも経験値を分配。レアな敵ほど多い。銀ならボーナス倍率。
      // レベルアップした個体は戦闘ステータスを再計算し、LV UP 演出を出す。
      if (window.Collection && window.Collection.awardDeployedExp) {
        const exp = Math.round(window.Collection.expValueFor(foeId) * expMul);
        for (const uid of window.Collection.awardDeployedExp(exp)) this.refreshAllyLevel(uid);
      }
      // 装備ドロップ (STEP9-a): 通常敵のみ一定確率で1個。ボーナス敵(金=格上ドロップ/銀=経験値)は
      // 上で個別処理済みなので通常ドロップは回さない。
      if (!victim.isBonusEnemy && window.Equipment && window.Equipment.rollAndAddDrop) {
        // 案イ: ドロップ元の敵実ステ(ステージ倍率済み)を渡し、装備数値をその帯に連動スケール
        const item = window.Equipment.rollAndAddDrop({
          dropStats: { atk: victim.atk, def: victim.def, magic: victim.magic, magicRes: victim.magicRes, hp: victim.maxHp },
          stage: this.dropIlvl(), // 難易度オフセット込み(ハード/ヘルは格上ilvl)
        });
        if (item) this.spawnEquipChest(dropX, dropY, item);
      }
      if (victim.isBoss) { // ボス撃破: 専用バーを消し、ステージクリアへ進めるよう記録
        this.boss = null;
        this.bossDefeated = true;
        this.hideBossBar();
        // ボス限定ドロップ: 未所持の固有武器(神話ティア)を極低確率で1本。希少価値の要。
        if (window.Equipment && window.Equipment.rollBossUnique) {
          const uniq = window.Equipment.rollBossUnique({
            dropStats: { atk: victim.atk, def: victim.def, magic: victim.magic, magicRes: victim.magicRes, hp: victim.maxHp },
            stage: this.dropIlvl(),
          });
          if (uniq) {
            this.spawnBonusPopup(dropX, dropY - 28, '神話ドロップ!', '#ff4d6d');
            this.spawnEquipChest(dropX, dropY - 12, uniq);
          }
        }
        if (victim.isMirror && MIRROR_BOSS.reward) this.grantMirrorReward(dropX, dropY, victim); // 周回突破の特別報酬
      }
      this.destroyUnit(victim);
      this.enemies.splice(ei, 1);
      // wave-cleared / stage-cleared handling happens in stepBattle
    } else if (victim === this.player) {
      // player down — pause, then revive
      this.state = 'down';
      this.timer = PLAYER_DOWN_DELAY;
      this.player.hp = 0;
      this.statusText.setText('負けたんだよね…').setVisible(true);
    } else {
      // 仲間がやられた: その場で「ダウン」状態に。REVIVE_DELAY 秒後に復活する。ダウン中は
      // 戦闘から外れ(攻撃しない/敵に狙われない)、編成からも外せない(下記 isAllyDown)。
      victim.hp = 0;
      victim.downTimer = REVIVE_DELAY;
      victim.vx = 0;
      victim.moveVel = 0;
      victim.statuses = {}; victim.vulnerableTimer = 0; victim.vulnerableMul = 1; // ダウンで状態異常/一時被ダメ乗算クリア
      this.spawnBonusPopup(this.worldToScreenX(victim.worldX), SPRITE_BASELINE_Y - victim.cfg.headHeight * victim.scale - 4, 'ダウン…', '#ff8f9e');
    }
  }

  // --- level system ---
  enemyStatsForStage() {
    const s = this.stage;
    // 難易度倍率(ノーマル1.0/ハード2.0/ヘル4.0)。ここ1箇所で掛けると 雑魚/ボス(spawnBoss)/装備ドロップ
    // (dropStats=victim.maxHp連動)が一括で追従する。味方Lvは不変=装備/パッシブ/合体で挑むエンドコンテンツ。
    const difMul = DIFFICULTY_MUL[Math.min(this.difficulty || 0, DIFFICULTY_MUL.length - 1)] || 1;
    // stage1-3 は緩和係数で敵HP/atkを抑制(最小パーティで理不尽死しない)。stage4+ は係数1.0で大確定のまま不変。
    const growHp = (1 + LEVEL.enemyHpPerStage * (s - 1)) * stageRelief(s, 'hp') * difMul; // HP/防御系: 撃破感(据え置き)
    const growAtk = (1 + LEVEL.enemyAtkPerStage * (s - 1)) * stageRelief(s, 'atk') * difMul; // 攻撃系: 薄く(ホードで前衛が溶けない)。HPと別軸
    return {
      maxHp: Math.round(ENEMY_STATS.maxHp * growHp),
      atk: Math.max(1, Math.round(ENEMY_STATS.atk * growAtk)),
      def: Math.round(ENEMY_STATS.def * growHp), // 防御はHP側(撃破感=味→敵ttk維持)
      magic: Math.max(1, Math.round(ENEMY_STATS.magic * growAtk)),
      magicRes: Math.round(ENEMY_STATS.magicRes * growHp),
      critRate: ENEMY_STATS.critRate,
      critDmg: ENEMY_STATS.critDmg,
      cooldown: ENEMY_STATS.cooldown,
    };
  }

  // 装備ドロップの ilvl: 難易度で 45(=1周) ずつ格上げ(表示・経験値変換価値の区別用)。装備の数値自体は
  // 敵実ステ(victim.maxHp=難易度倍率済み)連動で既に追従するので、ここは"帯"を区別するだけ。
  dropIlvl() { return this.stage + (this.difficulty || 0) * STAGE.total; }

  // 解禁カーブの想定Lv(grind-gate基準・進行目安)。省略時は現ステージ。敵スケール調整/UIの基準に使う。
  unlockLv(stage) { return unlockLvForStage(stage == null ? this.stage : stage); }

  xpToNext() {
    return LEVEL.xpBase + (this.level - 1) * LEVEL.xpStep;
  }

  // プレイヤーの戦闘ステータスを「素ステ(PLAYER_STATS + レベル成長) + 装備合算」で再計算する
  // 1か所。装備の着脱・レベルアップ時に走り、9-aで集約した computeHit がこの結果を参照する
  // (= 武器の atk が攻撃力を上げ、防具の def が軽減を上げる、等が戦闘に効く)。
  // heal=true で満タンに (レベルアップ時)。装備変更時は false (HP維持・上限クランプのみ)。
  applyPlayerStats(heal) {
    const lvl = this.level;
    const eq = (window.Equipment && window.Equipment.bonusTotals) ? window.Equipment.bonusTotals() : {};
    const b = (k) => eq[k] || 0;
    // パッシブ4枠の加算 (メインキャラもパッシブを持つ)。素ステ + 装備 + パッシブ を合算。
    const pb = (window.Collection && window.Collection.passiveBonus)
      ? window.Collection.passiveBonus(this.playerPassives)
      : { hp: 0, atk: 0, def: 0, magic: 0, magicRes: 0, moveSpd: 0, atkSpd: 0, critRate: 0, critDmg: 0, erode: 0, grace: 0, greed: 0 };
    const p = this.player;
    // プレイヤーも味方と同じ飽和カーブに統一: PLAYER_STATS(基準) × levelMul × PLAYER_SCALE_MUL → round → +装備 +パッシブ。
    // levelMul は collection と同一関数(線形・案B)。hp/atk/def/magic/magicRes に適用(味方の level:true と同じ集合)。
    // moveSpd/atkSpd/crit は味方同様 levelMul 非適用(下で従来どおり flat)。special の statMul は末尾 applyPlayerRole で適用。
    const lm = (window.Collection && window.Collection.levelMul) ? window.Collection.levelMul(lvl) : 1;
    const sc = (base) => Math.round((base || 0) * lm * PLAYER_SCALE_MUL);
    // パッシブは {flat, pct}(collection の passiveBonus と同形式)。素ステ×(1+パッシブ%) + 装備 + 固定パッシブ。
    // (%化パッシブ=power/guard/vigor は pct、swift/crit/special は flat)。※味方 statsOf と同じ積み方。
    p.maxHp = Math.round(sc(PLAYER_STATS.maxHp) * (1 + (pb.pct.hp || 0))) + b('hp') + (pb.flat.hp || 0);
    p.atk = Math.round(sc(PLAYER_STATS.atk) * (1 + (pb.pct.atk || 0))) + b('atk') + (pb.flat.atk || 0);
    p.def = Math.round(sc(PLAYER_STATS.def) * (1 + (pb.pct.def || 0))) + b('def') + (pb.flat.def || 0);
    // ★3条件効果フラグ。てっぺき★3=防御の一部を攻撃へ還元 (派生ステ)。
    p.t3 = (window.Collection && window.Collection.passiveTier3) ? window.Collection.passiveTier3(this.playerPassives) : {};
    p.t4 = (window.Collection && window.Collection.passiveTier4) ? window.Collection.passiveTier4(this.playerPassives) : {};
    const guardT3 = window.Collection && window.Collection.PASSIVE_DEFS.guard.t3;
    if (p.t3.guard && guardT3) p.atk += Math.round(p.def * guardT3.convFrac);
    p.magic = Math.round(sc(PLAYER_STATS.magic) * (1 + (pb.pct.magic || 0))) + b('magic') + (pb.flat.magic || 0);
    p.magicRes = Math.round(sc(PLAYER_STATS.magicRes) * (1 + (pb.pct.magicRes || 0))) + b('magicRes') + (pb.flat.magicRes || 0);
    p.critRate = PLAYER_STATS.critRate + b('critRate') + (pb.flat.critRate || 0);
    p.critDmg = PLAYER_STATS.critDmg + b('critDmg') + (pb.flat.critDmg || 0);
    // atkSpd → 攻撃間隔 (速いほど短い。素 + 装備 + パッシブ)。攻撃が速くなる = 敵を倒すのが速くなる。
    const atkSpd = (PLAYER_STATS.atkSpd || 0) + b('atkSpd') + (pb.flat.atkSpd || 0);
    p.interval = Phaser.Math.Clamp(1.4 - atkSpd * 0.04, 0.4, 1.6);
    p.baseInterval = p.interval;
    if (p.cooldownMax < p.interval) p.cooldownMax = p.interval;
    if (p.cooldown > p.interval) p.cooldown = p.interval;
    // moveSpd → 接近速度を穏やかに上げる / knockback → 与ノックバック倍率(%加算)
    p.speed = MOVE.PLAYER_SPEED * (1 + (b('moveSpd') + (pb.flat.moveSpd || 0)) * 0.03);
    p.kbPower = 1 + b('knockback') / 100;
    // パッシブ蝕み/慈雨/強欲のメカニクス係数 (1=効果なし)。回復/状態異常エリア等で参照。
    p.erodeMul = 1 + (pb.flat.erode || 0);
    p.graceMul = 1 + (pb.flat.grace || 0);
    p.greedMul = 1 + (pb.flat.greed || 0);
    p.hp = heal ? p.maxHp : Math.min(p.hp, p.maxHp);
    // 攻撃属性(属性武器): 装備中の武器の element を反映。無属性 or 武器なしは neutral。
    // computeHit が p.element から属性サブダメ・貫通・状態異常を自動で乗せる(ELEMENT_DEFS)。
    p.element = (window.Equipment && window.Equipment.weaponElement && window.Equipment.weaponElement()) || 'neutral';
    this.applyPlayerRole(); // special(アクセ)のロール配線を毎回確定 (無ければ近接へ完全リセット)
  }

  // special(アクセのロール変化) を毎回確定する。装備onChange→applyPlayerStats 経由で走るので、
  // 差分適用ではなく「def適用 or 完全リセット」を都度確定させ、着脱でロールが残らないようにする。
  // 器-1では位置取りには触れない (tier は据え置き、後列化・caster前進は器-2)。
  applyPlayerRole() {
    const p = this.player;
    if (!p) return;
    const acc = (window.Equipment && window.Equipment.getEquipped) ? window.Equipment.getEquipped('accessory') : null;
    const key = acc && acc.special;
    const def = key ? SPECIAL_DEFS[key] : null;
    if (def) {
      p.role = def.role;
      p.skill = def.skill;
      p.ranged = !!def.ranged;
      p.setter = !!def.setter;
      p.fieldKind = def.fieldKind || null;
      // 仲間のスキル配線(game.js:1499-1506)相当をプレイヤーへ: 射程・攻撃間隔をスキルに合わせる
      const sk = SKILLS[def.skill] || SKILLS[DEFAULT_SKILL];
      p.attackRange = sk.range;
      p.interval = p.baseInterval * sk.cdMul;
      if (p.cooldownMax < p.interval) p.cooldownMax = p.interval;
      if (p.cooldown > p.interval) p.cooldown = p.interval;
      // 効果-1: ロール別ステ補正(乗算)を最終ステに1回だけ適用。積み上げ後(PLAYER_STATS+Lv+装備+
      // パッシブ)に掛けるので育成段階を問わず"ロールが変わった感"が一定。無いキーは等倍(×1)。
      if (def.statMul) {
        const INT = { maxHp: 1, atk: 1, def: 1, magic: 1, magicRes: 1, critRate: 1, critDmg: 1 };
        for (const k in def.statMul) {
          if (typeof p[k] !== 'number') continue;
          const v = p[k] * def.statMul[k];
          p[k] = INT[k] ? Math.round(v) : v; // 整数ステは丸め / graceMul等の係数はそのまま
        }
        if (p.hp > p.maxHp) p.hp = p.maxHp; // maxHp を下げた場合に現HPをクランプ (回復扱いはしない)
      }
    } else {
      // 近接デフォルトへ完全リセット (skill未設定 → performAttack で charge fallback)
      p.role = null;
      p.skill = undefined;
      p.ranged = false;
      p.setter = false;
      p.fieldKind = null;
      p.activeField = null; // 設置ロールから戻す時にフィールドを残さない
      p.attackRange = PLAYER_RANGE;
      p.interval = p.baseInterval;
    }
    p.tier = PLAYER_TIER; // 位置取りは据え置き (後列化は器-2)
  }

  // デバッグ: 装着アクセの special を magic/support/null に切替えてロール配線を確認する。
  // ※本番の入手手段ではない (入手=ドロップ/合成 は別途設計)。例: window.TBHGame.dbgSpecial('magic')
  dbgSpecial(key) {
    const Eq = window.Equipment;
    if (!Eq) return;
    let acc = Eq.getEquipped('accessory');
    if (!acc) { const it = Eq.add(Eq.makeItem({ slot: 'accessory', rarity: 'rare' })); Eq.equip(it.id); acc = Eq.getEquipped('accessory'); }
    if (acc) acc.special = key || null;
    this.applyPlayerStats(false); // ロール再確定 (HP維持)
    console.log('[dbg] accessory.special =', acc ? acc.special : null, '| player.skill =', this.player.skill, '| role =', this.player.role);
  }

  gainXp(n) {
    if (this.level >= LEVEL_CAP) { this.xp = 0; return; } // Lv99上限: これ以上は上がらず余剰も貯めない
    this.xp += n;
    let leveled = false;
    while (this.level < LEVEL_CAP && this.xp >= this.xpToNext()) {
      this.xp -= this.xpToNext();
      this.level += 1;
      leveled = true;
    }
    if (this.level >= LEVEL_CAP) this.xp = 0; // 上限到達時は余剰経験値を捨ててバーを空に
    if (leveled) {
      this.applyPlayerStats(true);
      this.showBanner('LEVEL UP!  Lv ' + this.level);
    }
  }

  // Clear the current stage and move on: bump the stage, swap the map at each
  // biome boundary (可変配分 MAP_STAGE_COUNTS), loop back to stage 1 after the last (=1周45)。
  // 難易度表示込みのステージバナー文字列 (難易度>0 のとき「ハード STAGE ...」)。
  stageBannerText() {
    const N = ' '; // 狭スペース(原文 thin space に合わせる)
    const d = (this.difficulty || 0) > 0 ? DIFFICULTY_NAMES[this.difficulty] + N : '';
    this.updateStageHud(); // ステージが変わるたび(バナー表示時)に常時HUDも更新
    return d + 'STAGE' + N + this.stage + N + MAPS[this.mapIndex].name;
  }

  // 常時HUD: 現在のステージ番号を左上に表示 (難易度が上がっていれば難易度名も付ける)。
  updateStageHud() {
    if (!this.stageHud) return;
    const d = (this.difficulty || 0) > 0 ? DIFFICULTY_NAMES[this.difficulty] + ' ' : '';
    this.stageHud.setText(d + 'STAGE ' + this.stage);
  }

  // 1周(45)クリア時: 上限未満なら難易度を1段上げ進捗を stage1 からに戻す。上限(ヘル)は昇格せず周回継続。
  // 返り値 true=昇格(バナー切替用)。※stage45→1 の1回だけ呼ばれる(多重発火しない)。
  onLapComplete() {
    if (this.difficulty < DIFFICULTY_MUL.length - 1) {
      this.difficulty += 1;
      this.maxStageReached = 1; // 新難易度は stage1 から (stage-select 再進行)
      return true;
    }
    return false; // ヘル(上限): 頭打ち=ヘルを繰り返す
  }

  advanceStage() {
    const wrapped = this.stage >= STAGE.total; // 現在が最終(45)なら次で1へ戻る=1周完了
    this.stage = (this.stage % STAGE.total) + 1;
    const promoted = wrapped ? this.onLapComplete() : false; // 1周完了で難易度++(上限未満)
    this.maxStageReached = Math.max(this.maxStageReached, this.stage);
    this.stageKills = 0;
    const newMap = mapIndexForStage(this.stage);
    if (newMap !== this.mapIndex) {
      this.mapIndex = newMap;
      this.buildBackground(newMap);
    }
    if (promoted) {
      this.showBanner('◆ ' + DIFFICULTY_NAMES[this.difficulty] + ' 解禁！ ◆'); // 次難易度解禁の演出
      window.dispatchEvent(new CustomEvent('tbh:ready')); // 難易度表示/stage-select を更新
    } else {
      this.showBanner(this.stageBannerText());
    }
  }

  // Spawn the next foe ahead and switch to the "running forward" state. The
  // player keeps whatever world X it has, so the battlefield flows in +X.
  beginAdvance() {
    this.clearEnemies();
    this.clearBullets(); // 残弾を掃除
    this.clearFields(); // 残エリアを掃除
    this.spawnTimer = 0; // 即座に補充開始 (maintainSpawns が前方を満たす)
    this.bossDefeated = false; // 新ステージ: ボスを再び出せるように
    this.wavePlan = stageWavePlan(this.stage); // ウェーブ-2: このステージ(地域深度)の波構成を確定
    this.waveIndex = 0; // 現在の波(0..wavePlan.length)。length到達=全波クリア→ボス
    this.waveKills = 0; // 現波の撃破数 (count 到達で次波へ)
    this.waveSpawned = 0; // 現波で湧かせた数 (count まで湧かせたら供給停止し残りを倒すのを待つ)
    this.hideBossBar();
    // clear any leftover recoil so the run starts clean
    this.player.vx = 0;
    this.player.hopTime = 0;
    this.state = 'fighting'; // 乱戦状態へ (create/reset は直後に 'entering' で上書き)
    this.phase = 'inRange';
  }

  // Attack cooldowns keep ticking while advancing, so a unit arrives already
  // charged and can strike on contact. Clamped at 0 (ready, not over-charged).
  chargeWhileAdvancing(dt) {
    for (const a of this.actors()) a.cooldown = Math.max(0, a.cooldown - dt);
    for (const e of this.enemies) e.cooldown = Math.max(0, e.cooldown - dt);
  }

  // On death, restart the CURRENT stage from the beginning: player back to the
  // start, this stage's kills reset (stage/map kept). Collected shards
  // (Collection) are meta-progression and are intentionally kept.
  resetStage() {
    this.player.hp = this.player.maxHp;
    this.player.cooldown = this.player.interval;
    this.player.cooldownMax = this.player.interval;
    this.player.vx = 0;
    this.player.hopTime = 0;
    this.player.worldX = MOVE.PLAYER_START_X;

    this.stageKills = 0;
    this.statusText.setVisible(false);

    this.cameraX = this.player.worldX - CAM.START_BEHIND;
    this.beginAdvance(); // spawn the first wave
    this.repositionParty();
    this.state = 'entering'; // walk back in from the left
    this.showBanner(this.stageBannerText()); // ハイフン無し・狭スペース
  }

  destroyUnit(unit) {
    unit.shadow.destroy();
    for (const s of unit.outline) s.destroy();
    if (unit.auraGfx) for (const k in unit.auraGfx) { if (unit.auraGfx[k]) unit.auraGfx[k].destroy(); }
    if (unit.statusFx) for (const k in unit.statusFx) { if (unit.statusFx[k]) unit.statusFx[k].destroy(); }
    if (unit.haze) unit.haze.destroy();
    unit.sprite.destroy();
    if (unit.downLabel) unit.downLabel.destroy();
    if (unit.wipeBg) unit.wipeBg.destroy();
    unit.bars.hpBg.destroy();
    unit.bars.hpFill.destroy();
    unit.bars.cdBg.destroy();
    unit.bars.cdFill.destroy();
  }

  // brief tint flash on a sprite (hit feedback)
  flash(sprite, color) {
    sprite.setTint(color);
    this.time.delayedCall(70, () => {
      if (sprite.active) sprite.clearTint();
    });
  }

  // Gentle trailing follow that speeds up if the player nears a screen edge.
  stepCamera(dt) {
    const target = this.viewAnchorX(); // 後方キャスト時は前線を画面中央へ (近接時は player と一致)
    const anchorScreenX = this.worldToScreenX(target);
    const nearEdge =
      anchorScreenX < CAM.EDGE_MARGIN || anchorScreenX > VIEW_W - CAM.EDGE_MARGIN;
    const speed = nearEdge ? CAM.CATCHUP_SPEED : CAM.FOLLOW_SPEED;
    const t = 1 - Math.exp(-speed * dt);
    let step = (target - this.cameraX) * t;
    // 後方キャスト時はパン速度を上限でクランプ。アンカーが跳ぶ(前線入替/ステージ入場)瞬間も
    // カメラが一定速で滑らかに追う(=がくん防止)。近接(_casterFront=null)時はクランプせず従来通り。
    if (this._casterFront) {
      const cap = CAM.casterPanCap * dt;
      step = Phaser.Math.Clamp(step, -cap, cap);
    }
    this.cameraX += step;
    this.cameraEmergency = nearEdge;
  }

  draw() {
    if (this.animMap2) {
      // map_2 biome: feed camera (scroll) + real time (animation), then refresh.
      this.animMap2.__CAM = this.cameraX * 0.75; // match the ground feed factor
      this.animMap2.frame(this.elapsedSec * 1000);
      this.animCanvas.refresh();
    } else if (this.animCompose) {
      // animated maps: composite all layers + live lava/ocean into the canvas
      this.animCompose(this.animCanvas.context, this.cameraX, this.bgTime);
      this.animCanvas.refresh();
    } else {
      // static parallax: scroll by camera*speed (tilePosition is unscaled source
      // px, so divide by tileScale to get the right visible shift).
      const sc = this.currentMap.scale;
      for (const ts of this.bgLayers) {
        ts.tilePositionX = (this.cameraX * ts.spd) / sc;
      }
    }
    this.drawUnit(this.player);
    for (const a of this.allies) this.drawUnit(a);
    for (const e of this.enemies) this.drawUnit(e);
  }

  // Pick the animation by priority and face the right way. Switching is guarded
  // (unit.loop) so a loop never restarts every frame. Priority:
  //   down (defeated) > damage (just hit) > run (long advance) > walk (re-close)
  //   > idle. Falls back gracefully when a unit lacks an animation.
  updateUnitAnim(unit) {
    const want = this.desiredAnim(unit);
    if (unit.loop !== want) {
      unit.loop = want;
      const key = unit.cfg.key + '_' + want;
      // attack motions play stretched to the attack pace (duration override);
      // every other animation plays at its authored frame rate.
      if ((want === 'attack' || want === 'attack2') && unit.attackDurationMs > 0) {
        const cfg = { key, duration: unit.attackDurationMs };
        unit.sprite.play(cfg);
        for (const s of unit.outline) s.play(cfg);
      } else {
        unit.sprite.play(key, true);
        for (const s of unit.outline) s.play(key, true);
      }
    }
    // facing: flip only if the source's default direction disagrees
    const dir = this.visualFacing(unit);
    const flip = unit.cfg.faceRight ? dir < 0 : dir > 0;
    unit.sprite.setFlipX(flip);
    for (const s of unit.outline) s.setFlipX(flip);
  }

  desiredAnim(unit) {
    const a = unit.cfg.anims;
    if (unit === this.player && this.state === 'down' && a.down) return 'down';
    if (unit.damageTime > 0 && a.damage) return 'damage';
    // mid-combat swing (player picks one of two motions; enemies/allies with an
    // attack sheet play theirs). Any attacking unit shows its swing while it lasts.
    if (
      this.state === 'fighting' &&
      unit.attackTime > 0 &&
      unit.attackAnim &&
      a[unit.attackAnim]
    )
      return unit.attackAnim;
    if (unit === this.player) {
      if (a.run && this.playerIsRunning()) return 'run';
      if (a.walk && this.playerIsWalking()) return 'walk';
    }
    return 'idle';
  }

  // run = long exploration move (advancing to the next foe / exiting the stage)
  playerIsRunning() {
    return this.state === 'advancing' || this.state === 'exiting' || this.state === 'entering';
  }
  // walk = short in-combat move toward the player's target (e.g. chasing a foe)
  playerIsWalking() {
    if (this.state === 'fighting' && this.player.target && this.enemies.indexOf(this.player.target) >= 0) {
      const gap = Math.abs(this.player.target.worldX - this.player.worldX);
      return gap > this.player.attackRange + 1 && !this.isRecoiling(this.player);
    }
    return false;
  }

  // +1 = should face +X, -1 = should face -X. Each unit faces its current target.
  visualFacing(unit) {
    const enemySide = this.enemies.indexOf(unit) >= 0;
    const t = unit.target;
    const valid = t && (enemySide ? this.actors().indexOf(t) >= 0 : this.enemies.indexOf(t) >= 0);
    if (valid) return Math.sign(t.worldX - unit.worldX) || (enemySide ? -1 : 1);
    if (enemySide) return -1; // foe faces the incoming party by default
    return 1; // heroes face +X (toward the foes)
  }

  // やられた仲間を画面隅の「ワイプ」(灰色の小窓)に描く。隊列の影/枠/HPバーは隠す。
  // 並び順は「現在ダウン中の仲間の中での順番」で毎フレーム詰めて算出する(復活で隙間が
  // できても重ならない・常に右端から詰めて並ぶ)。
  drawWipe(unit) {
    const downed = this.allies.filter((a) => a.downTimer > 0);
    const idx = Math.max(0, downed.indexOf(unit));
    const cx = WIPE.x0 + idx * WIPE.gap;
    if (!unit.wipeBg) {
      unit.wipeBg = this.add.rectangle(0, 0, WIPE.boxW, WIPE.boxH, 0x182430, 0.8)
        .setStrokeStyle(2, 0xff8fc0).setDepth(47.9);
    }
    unit.wipeBg.setVisible(true).setPosition(cx, WIPE.feetY - WIPE.boxH / 2 + 7);
    const s = unit.sprite;
    s.setVisible(true).setDepth(48);
    s.x = cx; s.y = WIPE.feetY;
    s.scaleX = WIPE.scale; s.scaleY = WIPE.scale;
    s.setTint(WIPE.tint); s.setAlpha(0.95);
    unit.shadow.setVisible(false);
    for (const o of unit.outline) o.setVisible(false);
    const b = unit.bars;
    [b.hpBg, b.hpFill, b.cdBg, b.cdFill].forEach((r) => r.setVisible(false));
    if (!unit.downLabel) {
      unit.downLabel = this.add.text(0, 0, '', {
        fontFamily: 'MPLUSRounded1c, Segoe UI, sans-serif', fontSize: '11px',
        color: '#ffd6dd', fontStyle: 'bold', stroke: '#7a2233', strokeThickness: 3,
      }).setOrigin(0.5).setDepth(49);
    }
    unit.downLabel.setVisible(true).setText(String(Math.ceil(unit.downTimer)))
      .setPosition(cx, WIPE.feetY + 6);
  }

  // ワイプ表示から通常の隊列表示へ戻す (復活時 / ステージリセット時)。
  restoreFromWipe(u) {
    u.downTimer = 0; u.wipeSlot = 0; u.statuses = {}; // 復活時も状態異常クリア (第3段-B2)
    u.sprite.clearTint(); u.sprite.setAlpha(1); u.sprite.setVisible(true); u.sprite.setDepth(DEPTH.ally);
    u.shadow.setVisible(true);
    for (const s of u.outline) { s.setVisible(true); s.setAlpha(1); }
    if (u.bars) [u.bars.hpBg, u.bars.hpFill, u.bars.cdBg, u.bars.cdFill].forEach((r) => r.setVisible(true));
    if (u.wipeBg) u.wipeBg.setVisible(false);
    if (u.downLabel) u.downLabel.setVisible(false);
  }

  // 放射グラデ(中心α最大→端α0)の白テクスチャを1枚だけ用意。各ユニットのフィルターはこれを tint して
  // 使う(端が自然にぼけ、ベタ矩形の境界カクつきを避ける)。生成済みなら何もしない。
  ensureHazeTexture() {
    if (this.textures.exists('hazeRadial')) return;
    const s = HAZE.texSize;
    const cv = this.textures.createCanvas('hazeRadial', s, s);
    if (!cv) return;
    const ctx = cv.getContext();
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    cv.refresh();
  }

  drawUnit(unit) {
    this.updateUnitAnim(unit);

    const sx = this.worldToScreenX(unit.worldX);
    // ダウン中の仲間: 画面隅の「ワイプ」(灰色の小窓)に表示し、隊列には描かない
    if (unit.downTimer > 0) { if (unit.roleRing) unit.roleRing.setVisible(false); if (unit.haze) unit.haze.setVisible(false); this.drawWipe(unit); return; }
    if (unit.downLabel) unit.downLabel.setVisible(false);
    if (unit.wipeBg) unit.wipeBg.setVisible(false);
    // 型バンド内も画面X順(手前=画面左=大depth)に個別depth化。これで「本体depth−ε」のフィルターが
    // 同型どうしの重なりにも差し込め、後ろ(奥)のキャラだけがかすむ。バンド間隔(10)未満に収める。
    const sxN = Phaser.Math.Clamp(sx / VIEW_W, 0, 1);
    const dyn = (unit.baseDepth != null ? unit.baseDepth : DEPTH.enemy) + (1 - sxN) * DEPTH_SORT.range;
    unit.sprite.setDepth(dyn);
    // hit reaction (render-only): instant squash that eases back, plus a small
    // recoil lean in the knockback direction. Never affects worldX/combat.
    // squash/lean reaction only for units WITHOUT a damage animation (the player
    // has one, so its damage anim conveys the hit instead of the squash)
    const e = unit.hurtTime > 0 && !unit.cfg.anims.damage ? unit.hurtTime / HURT.duration : 0;
    // 踏み込み(charge等)の表示オフセット: ターゲット方向へ出て戻る山なり。worldX は不変。
    let lunge = 0;
    if (unit.lungeTime > 0 && unit.lungeMax > 0) {
      const p = 1 - unit.lungeTime / unit.lungeMax; // 0→1
      lunge = unit.lungeDir * unit.lungeDist * Math.sin(Math.PI * p);
    }
    unit.sprite.x = sx + unit.hurtDir * HURT.lean * e + lunge;
    unit.sprite.scaleX = unit.scale * (1 + HURT.squashX * e);
    unit.sprite.scaleY = unit.scale * (1 - HURT.squashY * e);
    // rest the visible feet on the baseline: push the frame down by its empty
    // bottom padding (scaled), then subtract the cosmetic knockback hop.
    const restY = SPRITE_BASELINE_Y + unit.cfg.bottomPad * unit.scale;
    const hopP = unit.hopTime > 0 ? 1 - unit.hopTime / KNOCK.hopDuration : 0;
    unit.sprite.y = restY - KNOCK.hopHeight * Math.sin(Math.PI * hopP);
    // ground shadow stays at the feet (doesn't hop); shrinks a touch on a hop
    unit.shadow.x = sx;
    unit.shadow.setScale(1 - 0.35 * Math.sin(Math.PI * hopP));
    // outline silhouettes follow the sprite, offset by their thickness
    for (const s of unit.outline) {
      s.x = unit.sprite.x + s.ox;
      s.y = unit.sprite.y + s.oy;
      s.scaleX = unit.sprite.scaleX;
      s.scaleY = unit.sprite.scaleY;
      s.setDepth(dyn - DEPTH_SORT.outlineBehind); // 本体のすぐ奥へ追従(動的depth化に合わせる)
    }
    const b = unit.bars;
    // HP
    const hpRatio = Phaser.Math.Clamp(unit.hp / unit.maxHp, 0, 1);
    b.hpFill.width = b.fw * hpRatio;
    b.hpFill.fillColor = hpRatio > 0.5 ? 0x4be08c : hpRatio > 0.25 ? 0xe0c84b : 0xe05050;
    b.hpBg.x = sx;
    b.hpFill.x = sx - b.fw / 2;
    // クールタイム表示: 必殺技(固有技)を撃つユニット(味方/主人公/ボス)は"必殺技チャージ"を表示、それ以外(雑魚等)は
    // 従来の通常攻撃CT。満タン=発動間近。必殺技=金(溜め中は白点滅感)・通常=青 で色分け。
    const castsUnique = unit.ultCdMax > 0 && (unit === this.player || this.allies.indexOf(unit) >= 0 || unit.isBoss);
    const ready = castsUnique
      ? Phaser.Math.Clamp(1 - unit.ultCd / unit.ultCdMax, 0, 1)
      : Phaser.Math.Clamp(1 - unit.cooldown / unit.cooldownMax, 0, 1);
    b.cdFill.width = b.fw * ready;
    b.cdFill.fillColor = castsUnique ? (unit.ultWindup > 0 ? 0xffffff : 0xffd24a) : 0x6fc7ff;
    b.cdBg.x = sx;
    b.cdFill.x = sx - b.fw / 2;
    // 動的depth化に追従: バーは常に本体の少し上(dyn + BAR_DEPTH_OFFSET)に置き直す(でないと本体に隠れる)
    const bd = dyn + BAR_DEPTH_OFFSET;
    b.hpBg.setDepth(bd); b.hpFill.setDepth(bd + 0.01);
    b.cdBg.setDepth(bd); b.cdFill.setDepth(bd + 0.01);
    // 昇華: プレイヤーの現ロール足元リング(色のみ・追従)。★4オーラと同じ足元・可視制御。
    // role が無い(=近接)/非プレイヤーは非表示。ロール切替で色は毎フレーム反映。
    if (unit === this.player) {
      const def = unit.role ? SPECIAL_DEFS[unit.role] : null;
      const rc = def && def.ringColor;
      if (rc) {
        if (!unit.roleRing) {
          unit.roleRing = this.add.ellipse(0, SPRITE_BASELINE_Y - 2, ROLE_RING.w, ROLE_RING.bandH, rc, ROLE_RING.fillAlpha)
            .setStrokeStyle(1, rc, ROLE_RING.ringAlpha).setDepth(AURA.depth + ROLE_RING.depthOffset);
        }
        unit.roleRing.fillColor = rc;
        unit.roleRing.setStrokeStyle(1, rc, ROLE_RING.ringAlpha);
        unit.roleRing.x = sx;
        unit.roleRing.setVisible(this.isOnScreen(unit) && unit.hp > 0);
      } else if (unit.roleRing) {
        unit.roleRing.setVisible(false);
      }
    }
    // 重なり視認性フィルター(B-1): 本体のすぐ奥(dyn − behind)に放射グラデ半透過板を追従。後ろに重なった
    // キャラだけがフィルター越しにかすむ(重なり判定なし=depthの前後で自動)。全ユニットに1枚。
    this.ensureHazeTexture();
    if (!unit.haze) {
      unit.haze = this.add.image(0, 0, 'hazeRadial').setTint(HAZE.color).setBlendMode(Phaser.BlendModes.NORMAL);
    }
    const hz = unit.haze;
    const w = UNIT_SIZE * unit.scale * HAZE.scale;
    hz.setDisplaySize(w, w * HAZE.aspectY);
    hz.x = sx;
    hz.y = SPRITE_BASELINE_Y - unit.cfg.headHeight * unit.scale * HAZE.yOffsetFrac; // 胴あたり(実頭高=バーと同基準。フレーム高だと低身長×大scaleのメインで中心が上へ寄る。hop非依存で安定)
    hz.setDepth(dyn - HAZE.behind);
    hz.setAlpha((unit.isBoss ? HAZE.bossAlphaMul : 1) * HAZE.alpha);
    hz.setVisible(this.isOnScreen(unit) && unit.hp > 0);
  }

  drawDebug() {
    // battle screen carries no persistent text readout now (stats live in the menu);
    // only the debug indicator shows when debug mode is on.
    this.stageText.setText(this.debugMode ? '[DEBUG] 無敵 / 3HIT / 全開放' : '');
    this.statusText.setVisible(this.state === 'down');
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  transparent: true, // see-through canvas: only drawn sprites/ground show
  pixelArt: true,
  scene: [BattleScene],
};

// Start Phaser only after the custom fonts are loaded, so the first text it
// renders uses them (Phaser caches text textures; a fallback would otherwise
// stick until each text changes). Falls back to starting anyway on error.
function startGame() {
  // eslint-disable-next-line no-new
  new Phaser.Game(config);
}
if (document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load('700 16px "MPLUSRounded1c"'),
    document.fonts.load('16px "Melonano"'),
  ])
    .then(startGame)
    .catch(startGame);
} else {
  startGame();
}
