/* TBH - STEP 2.5-a: world-coordinate + camera foundation
 *
 * Units live in WORLD space (an absolute 1-D X axis on the map). A separate
 * camera decides which slice of the world is shown, and everything is
 * converted world -> screen at draw time. Combat (attack/damage/defeat) is
 * intentionally NOT implemented here; the next STEP lays it on top of this.
 *
 * The battle is a horizontal line: only X matters, no Y/depth.
 */

const VIEW_W = 800;
const VIEW_H = 120;
const UNIT_Y = 74; // screen Y for the units' bodies (battle is 1-D, Y is cosmetic)
const UNIT_SIZE = 44;

// ----------------------------------------------------------------------------
// Tunables (all gathered here for easy adjustment later)
// ----------------------------------------------------------------------------

// --- movement / engagement (world units; *_SPEED is world units per second) ---
const MOVE = {
  PLAYER_START_X: 0, // player's starting world X
  ENEMY_SPAWN_AHEAD: 520, // enemy spawns this far ahead (+X) of the player
  PLAYER_SPEED: 70, // player advances in +X at this speed
  ENEMY_SPEED: 45, // enemy advances in -X at this speed
  ATTACK_RANGE: 64, // stop when the gap between centers reaches this
};

// --- camera follow ---
// FOLLOW_SPEED/CATCHUP_SPEED are exponential approach rates (per second):
// higher = snappier, lower = laggier. EDGE_MARGIN is how close (px) the player
// may get to a screen edge before the camera switches to the fast catch-up.
const CAM = {
  FOLLOW_SPEED: 2.2, // normal, gentle trailing follow
  CATCHUP_SPEED: 11.0, // emergency follow when the player nears a screen edge
  EDGE_MARGIN: 170, // px from either screen edge that triggers catch-up
  START_BEHIND: 260, // start the camera this far behind, so launch shows catch-up
};

class BattleScene extends Phaser.Scene {
  constructor() {
    super('battle');
  }

  create() {
    // --- static background (screen space) ---
    this.add.rectangle(VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, 0x0d2229);
    this.add.rectangle(VIEW_W / 2, VIEW_H - 8, VIEW_W, 2, 0x3a8f80); // ground line

    // --- world reference posts, so camera scrolling is visible ---
    // Spread across a wide world span; repositioned each frame world->screen.
    this.posts = [];
    for (let wx = -400; wx <= 3000; wx += 150) {
      const post = this.add.rectangle(0, VIEW_H - 8, 2, 14, 0x2c6b62).setOrigin(0.5, 1);
      post.worldX = wx;
      this.posts.push(post);
    }

    // --- player (pink) ---
    this.player = {
      worldX: MOVE.PLAYER_START_X,
      speed: MOVE.PLAYER_SPEED,
      baseColor: 0xff5fa2,
      readyColor: 0xffd24b, // tint shown once stopped in range
      rect: this.add.rectangle(0, UNIT_Y, UNIT_SIZE, UNIT_SIZE, 0xff5fa2),
    };
    this.player.rect.setStrokeStyle(2, 0xffffff, 0.6);

    // --- enemy (black) ---
    this.enemy = {
      worldX: MOVE.PLAYER_START_X + MOVE.ENEMY_SPAWN_AHEAD,
      speed: MOVE.ENEMY_SPEED,
      baseColor: 0x111111,
      readyColor: 0x553333,
      rect: this.add.rectangle(0, UNIT_Y, UNIT_SIZE, UNIT_SIZE, 0x111111),
    };
    this.enemy.rect.setStrokeStyle(2, 0xffffff, 0.4);

    // --- camera (world X shown at the centre of the screen) ---
    // Start deliberately behind the player so the emergency catch-up is visible
    // on launch; it then settles into the gentle trailing follow.
    this.cameraX = this.player.worldX - CAM.START_BEHIND;

    this.phase = 'approach'; // 'approach' | 'inRange'

    // --- debug / confirmation UI (screen space) ---
    this.debugText = this.add.text(10, 8, '', {
      fontFamily: 'Consolas, monospace',
      fontSize: '14px',
      color: '#d8f0ea',
    });
    this.phaseText = this.add
      .text(VIEW_W - 10, 8, '', {
        fontFamily: 'Segoe UI, system-ui, sans-serif',
        fontSize: '15px',
        color: '#ffd24b',
        fontStyle: 'bold',
      })
      .setOrigin(1, 0);

    this.draw(); // initial placement
  }

  // world X -> screen X using the current camera position
  worldToScreenX(worldX) {
    return worldX - this.cameraX + VIEW_W / 2;
  }

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05); // clamp big stalls
    this.stepMovement(dt);
    this.stepCamera(dt);
    this.draw();
    this.drawDebug();
  }

  // Move player and enemy toward each other at their own speeds until the gap
  // closes to ATTACK_RANGE, then stop. No combat happens here.
  stepMovement(dt) {
    const gap = this.enemy.worldX - this.player.worldX;
    if (gap > MOVE.ATTACK_RANGE) {
      const closingSpeed = this.player.speed + this.enemy.speed;
      const need = gap - MOVE.ATTACK_RANGE;
      const close = Math.min(closingSpeed * dt, need); // never overshoot the range
      const playerShare = this.player.speed / closingSpeed;
      this.player.worldX += close * playerShare;
      this.enemy.worldX -= close * (1 - playerShare);
      this.phase = this.enemy.worldX - this.player.worldX <= MOVE.ATTACK_RANGE + 0.001 ? 'inRange' : 'approach';
    } else {
      this.phase = 'inRange';
    }
  }

  // Gentle trailing follow that speeds up if the player nears a screen edge,
  // keeping the player comfortably on-screen at all times.
  stepCamera(dt) {
    const target = this.player.worldX; // aim to centre the player
    const playerScreenX = this.worldToScreenX(this.player.worldX);
    const nearEdge =
      playerScreenX < CAM.EDGE_MARGIN || playerScreenX > VIEW_W - CAM.EDGE_MARGIN;
    const speed = nearEdge ? CAM.CATCHUP_SPEED : CAM.FOLLOW_SPEED;
    // frame-rate-independent exponential smoothing
    const t = 1 - Math.exp(-speed * dt);
    this.cameraX += (target - this.cameraX) * t;
    this.cameraEmergency = nearEdge;
  }

  draw() {
    const inRange = this.phase === 'inRange';

    this.player.rect.x = this.worldToScreenX(this.player.worldX);
    this.player.rect.fillColor = inRange ? this.player.readyColor : this.player.baseColor;

    this.enemy.rect.x = this.worldToScreenX(this.enemy.worldX);
    this.enemy.rect.fillColor = inRange ? this.enemy.readyColor : this.enemy.baseColor;

    for (const post of this.posts) {
      const sx = this.worldToScreenX(post.worldX);
      post.x = sx;
      post.setVisible(sx >= -4 && sx <= VIEW_W + 4);
    }
  }

  drawDebug() {
    const gap = (this.enemy.worldX - this.player.worldX).toFixed(0);
    this.debugText.setText(
      `player.x ${this.player.worldX.toFixed(0)}   enemy.x ${this.enemy.worldX.toFixed(0)}   gap ${gap}` +
        `\ncamera.x ${this.cameraX.toFixed(0)}   follow ${this.cameraEmergency ? 'CATCH-UP' : 'gentle'}`
    );
    this.phaseText.setText(this.phase === 'inRange' ? '● レンジ内で停止' : '→ 接近中');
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
