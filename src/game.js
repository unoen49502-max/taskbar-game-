/* TBH - STEP 2: auto-battle core
 * Player (pink) fixed on the right, enemies (black) spawn from the left.
 * Fixed-tick simulation (TICK_MS). Numbers are hard-coded for now.
 */

const TICK_MS = 100; // simulation step

// --- hard-coded balance (tuned later) ---
// NOTE: player interval temporarily set to 1.0s so the knockback reaction is
// easy to see; revert toward 0.5s once visuals are confirmed.
const PLAYER_STATS = { maxHp: 120, atk: 9, interval: 1.0 }; // interval in seconds
const ENEMY_STATS = { maxHp: 30, atk: 4, interval: 1.0 };

const VIEW_W = 800;
const VIEW_H = 120;

const PLAYER_X = 690; // player home (engagement anchor, right side)
const ENEMY_SPAWN_X = -44; // off-screen left, where the enemy appears
const ENEMY_ENGAGE_X = 600; // the "間合い" just in front of the player
const UNIT_Y = 74; // vertical center of the units' bodies
const UNIT_SIZE = 44;

// --- display-only motion tuning (no effect on combat logic) ---
const WALK_SPEED = 0.55; // px per ms while approaching (higher = faster)
const KNOCKBACK = {
  distance: 16, // how far the struck unit is pushed back
  outMs: 55, // time to reach the pushed-back point
  backMs: 130, // time to settle back to the anchor
  ease: 'Quad.Out',
};

class BattleScene extends Phaser.Scene {
  constructor() {
    super('battle');
  }

  create() {
    // background band
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x0d2229);
    this.add.rectangle(VIEW_W / 2, VIEW_H - 8, VIEW_W, 2, 0x3a8f80); // ground line

    this.defeated = 0;
    this.tickAccumulator = 0;
    this.state = 'fighting'; // 'fighting' | 'down'
    this.respawnTimer = 0; // seconds until player revives

    // --- player ---
    // anchorX/knock are DISPLAY-ONLY. Combat never reads them.
    this.player = {
      hp: PLAYER_STATS.maxHp,
      max: PLAYER_STATS.maxHp,
      atk: PLAYER_STATS.atk,
      cooldown: PLAYER_STATS.interval, // seconds until next attack
      interval: PLAYER_STATS.interval,
      anchorX: PLAYER_X, // home position for display
      knock: 0, // current knockback displacement (px)
      knockTween: null,
      rect: this.add.rectangle(PLAYER_X, UNIT_Y, UNIT_SIZE, UNIT_SIZE, 0xff5fa2),
    };
    this.player.rect.setStrokeStyle(2, 0xffffff, 0.6);
    this.playerBar = this.makeHpBar(PLAYER_X);

    // --- enemy (created on demand) ---
    this.enemy = null;
    this.enemyRect = this.add.rectangle(ENEMY_ENGAGE_X, UNIT_Y, UNIT_SIZE, UNIT_SIZE, 0x111111);
    this.enemyRect.setStrokeStyle(2, 0xffffff, 0.4);
    this.enemyBar = this.makeHpBar(ENEMY_ENGAGE_X);
    this.enemyApproach = null; // tween for the walk-in

    // --- UI text ---
    this.defeatedText = this.add.text(12, 8, 'Defeated: 0', {
      fontFamily: 'Segoe UI, system-ui, sans-serif',
      fontSize: '16px',
      color: '#d8f0ea',
    });
    this.statusText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, '', {
        fontFamily: 'Segoe UI, system-ui, sans-serif',
        fontSize: '28px',
        color: '#ff8080',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.spawnEnemy();
  }

  makeHpBar(centerX) {
    const w = UNIT_SIZE + 8;
    const y = UNIT_Y - UNIT_SIZE / 2 - 12;
    const bg = this.add.rectangle(centerX, y, w, 6, 0x333333).setOrigin(0.5);
    const fill = this.add.rectangle(centerX - w / 2, y, w, 6, 0x4be08c).setOrigin(0, 0.5);
    return { bg, fill, w, max: w };
  }

  updateHpBar(bar, ratio) {
    const r = Phaser.Math.Clamp(ratio, 0, 1);
    bar.fill.width = bar.max * r;
    bar.fill.fillColor = r > 0.5 ? 0x4be08c : r > 0.25 ? 0xe0c84b : 0xe05050;
  }

  spawnEnemy() {
    // anchorX/knock/engaged are DISPLAY-ONLY (engaged also gates when combat
    // may begin, but it is set by the walk-in animation, not by coordinates).
    this.enemy = {
      hp: ENEMY_STATS.maxHp,
      max: ENEMY_STATS.maxHp,
      atk: ENEMY_STATS.atk,
      cooldown: ENEMY_STATS.interval,
      interval: ENEMY_STATS.interval,
      anchorX: ENEMY_SPAWN_X, // walks from here...
      knock: 0,
      knockTween: null,
      engaged: false, // becomes true once the walk-in completes
    };
    this.enemyRect.setVisible(true);
    this.enemyBar.bg.setVisible(true);
    this.enemyBar.fill.setVisible(true);
    this.updateHpBar(this.enemyBar, 1);

    // walk in from off-screen left to the engagement distance. Duration is
    // distance-based so the walk speed stays constant regardless of layout.
    const enemy = this.enemy;
    this.enemyRect.x = ENEMY_SPAWN_X;
    const walkMs = Math.max(1, (ENEMY_ENGAGE_X - ENEMY_SPAWN_X) / WALK_SPEED);
    if (this.enemyApproach) this.enemyApproach.remove();
    this.enemyApproach = this.tweens.add({
      targets: enemy,
      anchorX: ENEMY_ENGAGE_X,
      duration: walkMs,
      ease: 'Linear',
      onComplete: () => {
        enemy.engaged = true; // only now does the brawl start
      },
    });
    this.positionUnit(this.enemyRect, this.enemyBar, enemy);
  }

  // Apply a unit's display position = anchor + knockback offset, and keep its
  // HP bar aligned. Keeps the visual layer fully separate from combat state.
  positionUnit(rect, bar, unit) {
    rect.x = unit.anchorX + unit.knock;
    bar.bg.x = rect.x;
    bar.fill.x = rect.x - bar.w / 2;
  }

  // Knock a struck unit backward (away from its opponent) then settle back.
  // dir: -1 pushes left, +1 pushes right. Display-only. The push-out and the
  // return use separate durations so each can be tuned independently.
  applyKnockback(unit, dir) {
    if (unit.knockTween) unit.knockTween.remove();
    unit.knock = 0;
    unit.knockTween = this.tweens.add({
      targets: unit,
      knock: dir * KNOCKBACK.distance,
      duration: KNOCKBACK.outMs,
      ease: KNOCKBACK.ease,
      onComplete: () => {
        unit.knockTween = this.tweens.add({
          targets: unit,
          knock: 0,
          duration: KNOCKBACK.backMs,
          ease: KNOCKBACK.ease,
          onComplete: () => {
            unit.knock = 0;
            unit.knockTween = null;
          },
        });
      },
    });
  }

  hideEnemy() {
    this.enemyRect.setVisible(false);
    this.enemyBar.bg.setVisible(false);
    this.enemyBar.fill.setVisible(false);
  }

  flash(rect, color) {
    const original = rect.fillColor;
    rect.fillColor = color;
    this.time.delayedCall(60, () => {
      if (rect.active) rect.fillColor = original;
    });
  }

  update(time, deltaMs) {
    this.tickAccumulator += deltaMs;
    while (this.tickAccumulator >= TICK_MS) {
      this.tickAccumulator -= TICK_MS;
      this.tick(TICK_MS / 1000);
    }
    // apply display positions every frame (approach + knockback offsets)
    this.positionUnit(this.player.rect, this.playerBar, this.player);
    if (this.enemy) {
      this.positionUnit(this.enemyRect, this.enemyBar, this.enemy);
    }
  }

  tick(dt) {
    if (this.state === 'down') {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.revivePlayer();
      return;
    }

    const enemy = this.enemy;
    if (!enemy) return;

    // combat only begins once the enemy has finished walking to the 間合い.
    // This is a display-driven flag, not a coordinate read.
    if (!enemy.engaged) return;

    // player attacks
    this.player.cooldown -= dt;
    if (this.player.cooldown <= 0) {
      this.player.cooldown += this.player.interval;
      enemy.hp -= this.player.atk;
      this.flash(this.enemyRect, 0x884444);
      this.applyKnockback(enemy, -1); // enemy pushed left, away from player
      this.updateHpBar(this.enemyBar, enemy.hp / enemy.max);
      if (enemy.hp <= 0) {
        this.onEnemyDefeated();
        return;
      }
    }

    // enemy attacks
    enemy.cooldown -= dt;
    if (enemy.cooldown <= 0) {
      enemy.cooldown += enemy.interval;
      this.player.hp -= enemy.atk;
      this.flash(this.player.rect, 0xaa3366);
      this.applyKnockback(this.player, 1); // player pushed right, away from enemy
      this.updateHpBar(this.playerBar, this.player.hp / this.player.max);
      if (this.player.hp <= 0) {
        this.onPlayerDown();
      }
    }
  }

  onEnemyDefeated() {
    this.defeated += 1;
    this.defeatedText.setText('Defeated: ' + this.defeated);
    this.enemy = null;
    this.hideEnemy();
    // brief beat before the next foe walks in
    this.time.delayedCall(200, () => {
      if (this.state === 'fighting') this.spawnEnemy();
    });
  }

  onPlayerDown() {
    this.state = 'down';
    this.respawnTimer = 2.0;
    this.player.hp = 0;
    this.updateHpBar(this.playerBar, 0);
    this.player.rect.fillColor = 0x663344;
    this.statusText.setText('やられ…').setVisible(true);
    this.enemy = null;
    this.hideEnemy();
  }

  revivePlayer() {
    this.state = 'fighting';
    this.player.hp = this.player.max;
    this.player.cooldown = this.player.interval;
    this.player.rect.fillColor = 0xff5fa2;
    // reset display offset so the player snaps back to its home position
    if (this.player.knockTween) this.player.knockTween.remove();
    this.player.knockTween = null;
    this.player.knock = 0;
    this.updateHpBar(this.playerBar, 1);
    this.statusText.setVisible(false);
    this.spawnEnemy();
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#0d2229',
  pixelArt: true,
  scene: [BattleScene],
};

// eslint-disable-next-line no-new
new Phaser.Game(config);
