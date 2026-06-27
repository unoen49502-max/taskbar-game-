// ============================================================================
// weapon-fx — ポータブルな弾エフェクトライブラリ（Phaser 3.60+）
// ----------------------------------------------------------------------------
// ピクセルアート風の弾テクスチャ・飛行アニメ・トレイル・着弾エフェクトを
// すべてコード生成（Graphics + Tween）で提供する。スプライト素材は不要。
//
// 依存：Phaser 3.60+ のみ（このプロジェクト固有のコードには一切依存しない）。
// 他のPhaserゲームへ流用する場合は lib/weapon-fx/ フォルダごとコピーし、
// 必要な関数を import するだけでよい。使い方は同フォルダの README.md を参照。
//
// 公開API（詳細はREADME）：
//   generateWeaponTextures(scene)            … create()で1回。弾テクスチャを生成
//   spinBullet / animateStarBullet /
//   animateGlowBullet(scene, bullet, scale)  … 弾生成直後に呼ぶ飛行アニメ
//   drawBulletTrails(gfx, groups, time)      … update()で毎フレーム。トレイル描画
//   spawnHitEffect(scene, x, y, fxType)      … 着弾時に呼ぶ
//   px / circle / ring / twinkle             … 描画プリミティブ（自作FX用）
//   BULLET_SCALE                             … 基準スケール倍率
//
// 弾スプライトに付けるメタ：
//   bullet._fxType   … 'default'|'starlight'|'breaker'|'galaxy'|'nova'|
//                       'cannon'|'fortress' など（トレイル/着弾の種類）
//   bullet._fxLevel  … 1〜（大きいほど派手に。省略時1）
//   bullet._bonusColors … cannon用の追加ハート色配列（任意）
// ============================================================================

export const BULLET_SCALE = 3;

// ===== カラーパレット（effect_lab準拠） =====
const P = {
    gold:   { d: 0xb48c1e, m: 0xffe064, b: 0xfffadc },
    pink:   { d: 0xa02846, m: 0xe8527a, b: 0xffb4c8 },
    white:  { d: 0xa0a5b4, m: 0xe6ebf5, b: 0xffffff },
    orange: { d: 0xb4500f, m: 0xffa032, b: 0xffdca0 },
    purple: { d: 0x50288c, m: 0xa064dc, b: 0xd2b4ff },
    blue:   { d: 0x1e5a8c, m: 0x44aaff, b: 0xcceeFF },
    magenta:{ d: 0xa00082, m: 0xff00cc, b: 0xff64e6 },
    outline: 0x140a1e,
};

// ===== ドット絵ヘルパー（モジュールレベル、他モジュールから再利用可能） =====

export function px(g, x, y, color, a = 1) {
    if (a <= 0) return;
    g.fillStyle(color, a);
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function circle(g, cx, cy, r, color, a = 1) {
    if (r < 0.5 || a <= 0) return;
    g.fillStyle(color, a);
    g.fillCircle(cx, cy, r);
}

export function ring(g, cx, cy, r, thick, color, a = 1) {
    if (r < 1 || a <= 0) return;
    g.lineStyle(thick, color, a);
    g.strokeCircle(cx, cy, r);
}

export function twinkle(g, x, y, size, color, a = 1) {
    for (let i = -size; i <= size; i++) {
        const f = 1 - Math.abs(i) / size;
        px(g, x + i, y, color, a * f);
        px(g, x, y + i, color, a * f);
    }
    const ds = Math.max(1, Math.floor(size * 0.5));
    for (let i = -ds; i <= ds; i++) {
        const f = 1 - Math.abs(i) / ds;
        px(g, x + i, y + i, color, a * f * 0.5);
        px(g, x + i, y - i, color, a * f * 0.5);
    }
}

export function generateWeaponTextures(scene) {

    function star5(g, cx, cy, oR, iR, color, a = 1, rot = 0) {
        if (oR < 1 || a <= 0) return;
        const pts = [];
        for (let i = 0; i < 10; i++) {
            const ang = rot - Math.PI / 2 + i * Math.PI / 5;
            const r = i % 2 === 0 ? oR : iR;
            pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
        }
        const minY = Math.floor(Math.min(...pts.map(p => p[1])));
        const maxY = Math.ceil(Math.max(...pts.map(p => p[1])));
        for (let y = minY; y <= maxY; y++) {
            const xs = [];
            for (let i = 0; i < pts.length; i++) {
                const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
                if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y))
                    xs.push(x1 + (y - y1) / (y2 - y1) * (x2 - x1));
            }
            xs.sort((a, b) => a - b);
            for (let i = 0; i < xs.length - 1; i += 2)
                for (let x = Math.floor(xs[i]); x <= Math.ceil(xs[i + 1]); x++)
                    px(g, x, y, color, a);
        }
    }

    function starOutline(g, cx, cy, oR, iR, rot = 0) {
        const pts = [];
        for (let i = 0; i < 10; i++) {
            const ang = rot - Math.PI / 2 + i * Math.PI / 5;
            const r = i % 2 === 0 ? oR : iR;
            pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]);
        }
        for (let i = 0; i < pts.length; i++) {
            const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
            const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 2);
            for (let s = 0; s <= steps; s++) {
                const t = s / steps;
                px(g, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, P.outline, 1);
            }
        }
    }

    function featherShape(g, cx, cy, len, width, rot, fillColor, highlightColor) {
        const ax = Math.cos(rot), ay = Math.sin(rot);
        const nx = -Math.sin(rot), ny = Math.cos(rot);
        const steps = Math.ceil(len * 2);
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const qx = cx + ax * len * t, qy = cy + ay * len * t;
            const topW = width * Math.sin(t * Math.PI) * (0.85 + t * (1 - t) * 0.3);
            const botW = width * 0.4 * Math.sin(Math.min(t * 1.3, 1.0) * Math.PI);
            for (let w = -Math.ceil(botW); w <= Math.ceil(topW); w++) {
                if (w < -botW || w > topW) continue;
                px(g, qx + nx * w, qy + ny * w, fillColor, w < 0 ? 0.78 : 1.0);
            }
            if (topW > 0.5) px(g, qx + nx * topW, qy + ny * topW, P.outline, 0.75);
            if (botW > 0.5) px(g, qx - nx * botW, qy - ny * botW, P.outline, 0.55);
        }
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            px(g, cx + ax * len * t, cy + ay * len * t, highlightColor, 0.45 + t * 0.45);
        }
    }

    // ===== テクスチャ定義 =====
    const defs = [
        // マジカル★ナックル：金色多層circle（effect_lab renderKnuckle F1-3 準拠）
        // 外側グロー → メイン → 明るい層 → 白ハイライト(offset) → ピンクリング
        { key: 'fx_knuckle', w: 18, h: 18, fn: (g) => {
            const c = 9, sR = 6;
            circle(g, c, c, sR + 2, P.gold.d, 0.25);        // 外側グロー
            circle(g, c, c, sR, P.gold.m, 0.9);              // メイン
            circle(g, c, c, sR - 1, P.gold.b, 0.7);          // 明るい層
            circle(g, c - 1, c - 1, sR - 2, P.white.b, 0.85);// 白ハイライト(左上offset)
            ring(g, c, c, sR + 0.5, 1, P.pink.m, 0.4);      // ピンクリング
            // 4方向スパーク（発射グローの名残）
            for (let i = 0; i < 4; i++) {
                const a = i * Math.PI / 2;
                px(g, c + Math.cos(a) * (sR + 2), c + Math.sin(a) * (sR + 2), P.white.b, 0.5);
            }
        }},

        // === star5系: 高解像度 + LINEAR で滑らかな星型 ===

        // スターライト★シュート（effect_lab renderStarlight f2 準拠、sR=5）
        { key: 'fx_starlight', w: 22, h: 22, smooth: true, fn: (g) => {
            const c = 11, sR = 5;
            // 外側グロー（薄め）
            circle(g, c, c, sR + 3, P.pink.d, 0.1);
            // アウトライン（ピンク暗色、黒ではなく）
            const oR = sR + 0.5, oIR = sR * 0.38 + 0.5;
            const pts = [];
            for (let i = 0; i < 10; i++) {
                const ang = -Math.PI / 2 + i * Math.PI / 5;
                const r = i % 2 === 0 ? oR : oIR;
                pts.push([c + Math.cos(ang) * r, c + Math.sin(ang) * r]);
            }
            g.lineStyle(1, P.pink.d, 0.7);
            g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < 10; i++) g.lineTo(pts[i][0], pts[i][1]);
            g.closePath(); g.strokePath();
            // 星本体
            star5(g, c, c, sR, sR * 0.38, P.pink.m, 1, 0);
            // 内側明るい星
            star5(g, c - 0.5, c - 0.5, sR * 0.55, sR * 0.2, P.pink.b, 0.85, 0);
            // 白コア
            circle(g, c, c, sR * 0.22, P.white.b, 0.95);
            // 星頂点のゴールドドット
            for (let i = 0; i < 5; i++) {
                const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
                px(g, c + Math.cos(a) * (sR - 0.5), c + Math.sin(a) * (sR - 0.5), P.gold.m, 0.7);
            }
            // 周囲のtwinkleスパーク（effect_lab sparkN準拠）
            for (let i = 0; i < 3; i++) {
                const a = i * (Math.PI * 2 / 3);
                const d = sR + 3 + (i % 2) * 2;
                const tc = i % 3 === 0 ? P.gold.b : (i % 3 === 1 ? P.pink.b : P.white.b);
                twinkle(g, c + Math.cos(a) * d, c + Math.sin(a) * d, 1 + i % 2, tc, 0.5);
            }
        }},

        // スター☆ブレイカー：金色星（44px、LINEAR、滑らかアウトライン）
        { key: 'fx_breaker', w: 44, h: 44, smooth: true, fn: (g) => {
            const c = 22, sR = 17;
            // グロー（中心に向かって濃くなるオーラ）
            circle(g, c, c, sR + 5, P.gold.d, 0.08);
            circle(g, c, c, sR + 3, P.gold.d, 0.15);
            circle(g, c, c, sR + 1, P.gold.m, 0.12);
            // 8方向の光線
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                for (let d = sR - 3; d <= sR + 2; d++)
                    px(g, c + Math.cos(a) * d, c + Math.sin(a) * d, P.gold.b, 0.35 * (1 - (d - sR + 3) / 5));
            }
            // アウトライン（ゴールド暗色、滑らか）
            const pts = [];
            for (let i = 0; i < 10; i++) { const a = -Math.PI/2 + i*Math.PI/5; pts.push([c+Math.cos(a)*(i%2===0?sR+1:sR*0.38+1), c+Math.sin(a)*(i%2===0?sR+1:sR*0.38+1)]); }
            g.lineStyle(1, P.gold.d, 0.5); g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<10;i++) g.lineTo(pts[i][0],pts[i][1]); g.closePath(); g.strokePath();
            // 星3層
            star5(g, c, c, sR, sR * 0.38, P.gold.m, 0.95, 0);
            star5(g, c, c, sR * 0.58, sR * 0.22, P.gold.b, 0.7, 0);
            star5(g, c, c, sR * 0.35, sR * 0.14, P.white.b, 0.85, Math.PI / 5);
            circle(g, c, c, 3, P.white.b, 0.95);
        }},

        // スパークル★ノヴァ：ゴールド星弾（32px、LINEAR）
        { key: 'fx_nova', w: 32, h: 32, smooth: true, fn: (g) => {
            const c = 16, sR = 10;
            circle(g, c, c, sR + 4, P.gold.d, 0.15);
            // アウトライン（ゴールド暗色、滑らか）
            const pts = [];
            for (let i = 0; i < 10; i++) { const a = -Math.PI/2 + i*Math.PI/5; pts.push([c+Math.cos(a)*(i%2===0?sR+1:sR*0.38+1), c+Math.sin(a)*(i%2===0?sR+1:sR*0.38+1)]); }
            g.lineStyle(1, P.gold.d, 0.5); g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<10;i++) g.lineTo(pts[i][0],pts[i][1]); g.closePath(); g.strokePath();
            star5(g, c, c, sR, sR * 0.38, P.gold.m, 1, 0);
            star5(g, c, c, sR * 0.5, sR * 0.18, P.white.b, 0.9, 0);
            circle(g, c, c, 2, P.white.b, 0.95);
        }},

        // スパークル★ノヴァ：ピンク星弾（32px、LINEAR）
        { key: 'fx_nova_pink', w: 32, h: 32, smooth: true, fn: (g) => {
            const c = 16, sR = 10;
            circle(g, c, c, sR + 4, P.pink.d, 0.15);
            const pts = [];
            for (let i = 0; i < 10; i++) { const a = -Math.PI/2 + i*Math.PI/5; pts.push([c+Math.cos(a)*(i%2===0?sR+1:sR*0.38+1), c+Math.sin(a)*(i%2===0?sR+1:sR*0.38+1)]); }
            g.lineStyle(1, P.pink.d, 0.5); g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for(let i=1;i<10;i++) g.lineTo(pts[i][0],pts[i][1]); g.closePath(); g.strokePath();
            star5(g, c, c, sR, sR * 0.38, P.pink.m, 1, 0);
            star5(g, c, c, sR * 0.5, sR * 0.18, P.white.b, 0.9, 0);
            circle(g, c, c, 2, P.white.b, 0.95);
        }},

        // キューティー★キャノン：ハート光弾（滑らかなcircle+triangle描画）
        { key: 'fx_cannon', w: 24, h: 24, smooth: true, fn: (g) => {
            const cx = 12, cy = 11, s = 8;
            // グロー
            circle(g, cx, cy - 1, s + 3, P.pink.d, 0.12);
            // ハート本体（circle2つ＋三角で滑らかハート）
            // ピンク外層
            g.fillStyle(P.pink.m, 1);
            g.fillCircle(cx - s * 0.3, cy - s * 0.25, s * 0.5);
            g.fillCircle(cx + s * 0.3, cy - s * 0.25, s * 0.5);
            g.fillTriangle(cx - s * 0.7, cy - s * 0.05, cx + s * 0.7, cy - s * 0.05, cx, cy + s * 0.7);
            // ピンク明るい内層
            g.fillStyle(P.pink.b, 0.8);
            g.fillCircle(cx - s * 0.22, cy - s * 0.3, s * 0.32);
            g.fillCircle(cx + s * 0.22, cy - s * 0.3, s * 0.32);
            g.fillTriangle(cx - s * 0.45, cy - s * 0.1, cx + s * 0.45, cy - s * 0.1, cx, cy + s * 0.45);
            // 白ハイライト
            g.fillStyle(P.white.b, 0.85);
            g.fillCircle(cx - s * 0.2, cy - s * 0.35, s * 0.18);
        }},

        // フォートレス近距離：大ハート弾（lab renderFortressClose準拠）
        { key: 'fx_fortress_close', w: 32, h: 32, smooth: true, fn: (g) => {
            const c = 16, hs = 12;
            circle(g, c, c, hs + 5, P.pink.d, 0.3);
            // ハート3層
            const so = hs + 1;
            for (let y = -so; y <= so; y++)
                for (let x = -so; x <= so; x++) {
                    const nx = x / so, ny = -(y - so * 0.15) / so;
                    const val = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * Math.pow(ny, 3);
                    if (val >= -0.2 && val <= 0.05)
                        px(g, c + x, c + y, P.outline, 0.8);
                }
            for (let y = -hs; y <= hs; y++)
                for (let x = -hs; x <= hs; x++) {
                    const nx = x / hs, ny = -(y - hs * 0.15) / hs;
                    if (Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * Math.pow(ny, 3) <= 0) {
                        const d = Math.sqrt(x * x + y * y) / hs;
                        px(g, c + x, c + y, d > 0.7 ? P.pink.m : (d > 0.35 ? P.pink.b : P.white.b), 1);
                    }
                }
            ring(g, c, c, hs + 2, 1.5, P.pink.d, 0.4);
        }},

        // フォートレス連射：オレンジ高速弾（多層グロー、lab準拠）
        { key: 'fx_fortress_mid', w: 20, h: 20, fn: (g) => {
            const c = 10, r = 6;
            circle(g, c, c, r + 3, P.orange.d, 0.25);
            circle(g, c, c, r, P.orange.m, 0.9);
            circle(g, c, c, r - 1, P.orange.b, 0.7);
            circle(g, c - 1, c - 1, r - 2, P.white.b, 0.85);
            ring(g, c, c, r + 0.5, 1, P.orange.d, 0.35);
        }},

        // フォートレス狙撃：貫通金星弾（lab renderFortressSnipe準拠）
        { key: 'fx_fortress_snipe', w: 36, h: 36, smooth: true, fn: (g) => {
            const c = 18, sR = 12;
            circle(g, c, c, sR + 4, P.gold.d, 0.25);
            // 8方向光条
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4;
                for (let d = sR; d <= sR + 4; d++)
                    px(g, c + Math.cos(a) * d, c + Math.sin(a) * d, P.gold.b, 0.35 * (1 - (d - sR) / 4));
            }
            starOutline(g, c, c, sR + 1, sR * 0.38 + 1, 0);
            star5(g, c, c, sR, sR * 0.38, P.gold.m, 0.95, 0);
            star5(g, c, c, sR * 0.55, sR * 0.2, P.gold.b, 0.75, 0);
            circle(g, c, c, 2.5, P.white.b, 0.95);
        }},

        // ギャラクシー★バースト：ピンク＋紫の追尾星弾（32px、LINEAR）
        { key: 'fx_galaxy', w: 32, h: 32, smooth: true, fn: (g) => {
            const c = 16, sR = 10;
            circle(g, c, c, sR + 4, P.purple.d, 0.2);
            starOutline(g, c, c, sR + 1, sR * 0.38 + 1, 0);
            star5(g, c, c, sR, sR * 0.38, P.purple.m, 1, 0);
            star5(g, c, c, sR * 0.55, sR * 0.2, P.pink.b, 0.8, Math.PI / 5);
            circle(g, c, c, 2, P.white.b, 0.95);
        }},

        // エンジェル★フェザー：白キラキラエフェクト（16x16ドット絵）
        // 大きいtwinkle十字＋周囲の小twinkle＋白グロー
        { key: 'fx_feather', w: 16, h: 16, fn: (g) => {
            const c = 8;
            // 白グロー
            circle(g, c, c, 6, P.white.d, 0.2);
            circle(g, c, c, 3, P.white.m, 0.35);
            // メインtwinkle（大きい十字）
            twinkle(g, c, c, 5, P.white.b, 0.9);
            // 中心の明るいコア
            circle(g, c, c, 1.5, P.white.b, 0.95);
            // 周囲の小twinkle 4個
            twinkle(g, c + 5, c - 3, 2, P.white.b, 0.5);
            twinkle(g, c - 4, c + 4, 2, P.white.m, 0.45);
            twinkle(g, c + 3, c + 5, 1.5, P.white.b, 0.4);
            twinkle(g, c - 5, c - 2, 1.5, P.white.m, 0.35);
        }},

        // ディヴァイン★ウィング：大きめtwinkle＋グロー
        { key: 'fx_wing', w: 20, h: 20, fn: (g) => {
            const c = 10;
            // グロー
            circle(g, c, c, 8, P.white.d, 0.15);
            circle(g, c, c, 5, 0xccddff, 0.25);
            // メインtwinkle（大きめ十字）
            twinkle(g, c, c, 7, P.white.b, 0.85);
            // 中心の明るいコア
            circle(g, c, c, 2, P.white.b, 0.95);
            // 角のアクセントドット
            twinkle(g, c + 6, c - 4, 2, P.gold.b, 0.4);
            twinkle(g, c - 5, c + 5, 2, 0xccddff, 0.35);
        }},
    ];

    for (const def of defs) {
        if (scene.textures.exists(def.key)) continue;
        const g = scene.make.graphics({ add: false });
        def.fn(g);
        g.generateTexture(def.key, def.w, def.h);
        g.destroy();
        // smooth: true → LINEAR(0)でアンチエイリアス、false → NEAREST(1)でドット感
        scene.textures.get(def.key).setFilter(def.smooth ? 0 : 1);
    }
}

// ===== 弾アニメーション =====

/**
 * circleベースのグロー弾用アニメ（ナックル・キャノン等）
 * 回転なし（円なので意味がない）、スケール脈動＋明滅で「生きている」感を出す
 * effect_labの飛行フレーム準拠：弾がわずかに脈打ちながら飛ぶ
 */
export function animateGlowBullet(scene, bullet) {
    bullet.setScale(BULLET_SCALE);
    // スケール脈動（微かに膨張→収縮）
    scene.tweens.add({
        targets: bullet,
        scaleX: BULLET_SCALE * 1.12,
        scaleY: BULLET_SCALE * 1.12,
        duration: 180,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
    });
    // エネルギー明滅
    scene.tweens.add({
        targets: bullet,
        alpha: { from: 1, to: 0.7 },
        duration: 100,
        yoyo: true,
        repeat: -1,
    });
}

/**
 * star5ベースの弾用アニメ（シュート・ブレイカー等）
 * ゆっくり回転＋明滅で星形を見せる
 */
export function animateStarBullet(scene, bullet, scale = BULLET_SCALE) {
    bullet.setScale(scale);
    // 星がゆっくり回転（effect_labのsr=f*(Math.PI*2/5)相当）
    scene.tweens.add({
        targets: bullet,
        angle: { from: bullet.angle, to: bullet.angle + 72 },
        duration: 400,
        repeat: -1,
    });
    scene.tweens.add({
        targets: bullet,
        alpha: { from: 1, to: 0.65 },
        duration: 90,
        yoyo: true,
        repeat: -1,
    });
}

// 後方互換（他武器で使用中）
export function animateBullet(scene, bullet) {
    animateStarBullet(scene, bullet);
}

/**
 * 全方位弾：回転＋拡縮＋明滅（ノヴァ用）
 */
export function spinBullet(scene, bullet, scale = BULLET_SCALE) {
    bullet.setScale(scale);
    scene.tweens.add({
        targets: bullet,
        scaleX: { from: scale, to: scale * 1.15 },
        scaleY: { from: scale, to: scale * 1.15 },
        alpha: { from: 1, to: 0.55 },
        duration: 130,
        yoyo: true,
        repeat: -1,
    });
}

// ===== 弾トレイル =====

/**
 * effect_lab準拠のトレイル＋スパークル描画
 * fillCircle使用で軽量（fillRect 1px×数百回 → fillCircle数回に削減）
 */
export function drawBulletTrails(trailGfx, bulletGroups, time) {
    trailGfx.clear();

    for (const group of bulletGroups) {
        if (!group || !group.active) continue;
        const children = group.getChildren();
        for (let ci = 0; ci < children.length; ci++) {
            const b = children[ci];
            if (!b.active || !b.body) continue;

            const vx = b.body.velocity.x;
            const vy = b.body.velocity.y;
            const speed = Math.sqrt(vx * vx + vy * vy);
            if (speed < 20) continue;

            const nx = -vx / speed;
            const ny = -vy / speed;

            const fxType = b._fxType;

            if (fxType === 'galaxy') {
                // === ギャラクシー：紫/ピンク/白の十字粒子 ===
                const gPhase = (time || 0) * 0.004;
                const gColors = [P.purple.b, P.pink.b, P.white.b, P.gold.b, P.purple.b];
                for (let i = 0; i < 5; i++) {
                    const dist = 10 + i * 12;
                    const spread = Math.sin(gPhase * 2.5 + i * 2.0) * 10;
                    const gpx = b.x + nx * dist + (-ny) * spread;
                    const gpy = b.y + ny * dist + nx * spread;
                    const fade = 0.6 - i * 0.09;
                    if (fade <= 0) continue;
                    const c = gColors[i];
                    const sz = 4 + (i % 2) * 2;
                    trailGfx.fillStyle(c, fade);
                    trailGfx.fillRect(Math.round(gpx) - sz, Math.round(gpy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(gpx), Math.round(gpy) - sz, 1, sz * 2 + 1);
                    trailGfx.fillStyle(P.white.b, fade * 0.7);
                    trailGfx.fillRect(Math.round(gpx) - 1, Math.round(gpy) - 1, 3, 3);
                }
            } else if (fxType === 'breaker') {
                // === ブレイカー：残像＋キラキラ ===
                const bPhase = (time || 0) * 0.003;
                const lv = b._fxLevel || 1;
                // 残像（弾と同じスプライトを薄くして少しずらす）
                // b._afterimages に前フレームの位置を記録
                if (!b._afterimages) b._afterimages = [];
                b._afterimages.push({ x: b.x, y: b.y });
                // 最初の数フレームは残像を出さない（出てすぐは残像なし）
                if (b._afterimages.length > 6) {
                    const imgs = b._afterimages;
                    // 古い方から3つ取って残像として描画
                    const indices = [
                        Math.max(0, imgs.length - 8),
                        Math.max(0, imgs.length - 14),
                        Math.max(0, imgs.length - 20),
                    ];
                    for (let i = 0; i < 3; i++) {
                        const idx = indices[i];
                        if (idx < 0 || idx >= imgs.length) continue;
                        const pos = imgs[idx];
                        const fa = 0.4 - i * 0.1;
                        // 弾のテクスチャキーで残像スプライトは重いのでGraphicsで近似
                        // 弾と同サイズ（fx_breaker sR=17 * BULLET_SCALE*1.2）
                        const sr = 17 * S * 1.2;
                        const rot = ((time || 0) - (b._spawnTime || 0)) * 0.001 * Math.PI * 0.8;
                        // 星5角形
                        trailGfx.fillStyle(P.gold.m, fa);
                        trailGfx.beginPath();
                        for (let v = 0; v < 10; v++) {
                            const a = rot - Math.PI / 2 + v * Math.PI / 5;
                            const r = v % 2 === 0 ? sr : sr * 0.38;
                            const sx = pos.x + Math.cos(a) * r;
                            const sy = pos.y + Math.sin(a) * r;
                            if (v === 0) trailGfx.moveTo(sx, sy);
                            else trailGfx.lineTo(sx, sy);
                        }
                        trailGfx.closePath();
                        trailGfx.fillPath();
                    }
                    // メモリ制限
                    if (imgs.length > 30) b._afterimages = imgs.slice(-25);
                }
                // キラキラ粒子
                const particleN = lv >= 6 ? 12 : 8;
                const bColors = [P.gold.b, P.gold.m, P.orange.m, P.white.b, P.gold.b, P.orange.b, P.gold.m, P.white.b, P.gold.b, P.orange.m, P.white.b, P.gold.m];
                for (let i = 0; i < particleN; i++) {
                    const dist = 6 + i * 8;
                    const spread = Math.sin(bPhase * 2.5 + i * 1.7) * (10 + lv * 2);
                    const bpx = b.x + nx * dist + (-ny) * spread;
                    const bpy = b.y + ny * dist + nx * spread;
                    const fade = 0.65 - i * 0.04;
                    if (fade <= 0) continue;
                    const c = bColors[i % bColors.length];
                    const sz = 5 + lv * 0.5 + (i % 3);
                    trailGfx.fillStyle(c, fade);
                    trailGfx.fillRect(Math.round(bpx) - sz, Math.round(bpy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(bpx), Math.round(bpy) - sz, 1, sz * 2 + 1);
                    const ds = Math.floor(sz * 0.5);
                    trailGfx.fillStyle(c, fade * 0.4);
                    for (let d = -ds; d <= ds; d++) {
                        trailGfx.fillRect(Math.round(bpx) + d, Math.round(bpy) + d, 1, 1);
                        trailGfx.fillRect(Math.round(bpx) + d, Math.round(bpy) - d, 1, 1);
                    }
                    trailGfx.fillStyle(P.white.b, fade * 0.6);
                    trailGfx.fillRect(Math.round(bpx) - 1, Math.round(bpy) - 1, 3, 3);
                }
            } else if (fxType === 'fortress') {
                // === フォートレス：ピンク＋白の十字粒子 ===
                const fPhase = (time || 0) * 0.004;
                const fColors = [P.pink.m, P.pink.b, P.white.b, P.pink.m];
                for (let i = 0; i < 4; i++) {
                    const dist = 10 + i * 12;
                    const spread = Math.sin(fPhase * 2 + i * 2.1) * 8;
                    const fpx = b.x + nx * dist + (-ny) * spread;
                    const fpy = b.y + ny * dist + nx * spread;
                    const fade = 0.55 - i * 0.1;
                    if (fade <= 0) continue;
                    const sz = 4 + (i % 2);
                    trailGfx.fillStyle(fColors[i], fade);
                    trailGfx.fillRect(Math.round(fpx) - sz, Math.round(fpy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(fpx), Math.round(fpy) - sz, 1, sz * 2 + 1);
                    trailGfx.fillStyle(P.white.b, fade * 0.7);
                    trailGfx.fillRect(Math.round(fpx) - 1, Math.round(fpy) - 1, 3, 3);
                }
            } else if (fxType === 'cannon') {
                // === キャノン：ピンクの十字粒子 ===
                const cPhase = (time || 0) * 0.004;
                const cColors = [P.pink.b, P.white.b, P.pink.m];
                for (let i = 0; i < 3; i++) {
                    const dist = 10 + i * 12;
                    const spread = Math.sin(cPhase * 2 + i * 2.5) * 6;
                    const cpx = b.x + nx * dist + (-ny) * spread;
                    const cpy = b.y + ny * dist + nx * spread;
                    const fade = 0.5 - i * 0.12;
                    if (fade <= 0) continue;
                    const sz = 3 + (i % 2);
                    trailGfx.fillStyle(cColors[i], fade);
                    trailGfx.fillRect(Math.round(cpx) - sz, Math.round(cpy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(cpx), Math.round(cpy) - sz, 1, sz * 2 + 1);
                    trailGfx.fillStyle(P.white.b, fade * 0.6);
                    trailGfx.fillRect(Math.round(cpx) - 1, Math.round(cpy) - 1, 2, 2);
                }
                // ボーナス色ハート（弾の周囲に回転、大きめ）
                if (b._bonusColors && b._bonusColors.length > 0) {
                    const bc = b._bonusColors;
                    const ringR = 28;
                    for (let i = 0; i < bc.length; i++) {
                        const a = cPhase * 2.5 + i * Math.PI * 2 / bc.length;
                        const hx = b.x + Math.cos(a) * ringR;
                        const hy = b.y + Math.sin(a) * ringR;
                        const s = 7;
                        // ハート描画（大きめ）
                        trailGfx.fillStyle(bc[i], 0.85);
                        trailGfx.fillCircle(hx - s * 0.5, hy - s * 0.25, s * 0.55);
                        trailGfx.fillCircle(hx + s * 0.5, hy - s * 0.25, s * 0.55);
                        trailGfx.fillTriangle(hx - s, hy + s * 0.1, hx + s, hy + s * 0.1, hx, hy + s * 1.2);
                        // 白ハイライト
                        trailGfx.fillStyle(0xffffff, 0.5);
                        trailGfx.fillCircle(hx - s * 0.3, hy - s * 0.35, s * 0.25);
                    }
                }
            } else if (fxType === 'nova') {
                // === ノヴァ：Lvで粒子増加 ===
                const nPhase = (time || 0) * 0.004;
                const lv = b._fxLevel || 1;
                const particleN = 2 + lv;
                const nColors = lv >= 4
                    ? [P.gold.m, P.pink.m, P.white.b, P.gold.b, P.pink.b]
                    : [P.gold.b, P.pink.b, P.white.b, P.gold.b, P.pink.b];
                for (let i = 0; i < particleN; i++) {
                    const dist = 8 + i * 9;
                    const spread = Math.sin(nPhase * 2.5 + i * 2.2) * (5 + lv);
                    const npx = b.x + nx * dist + (-ny) * spread;
                    const npy = b.y + ny * dist + nx * spread;
                    const fade = (0.45 + lv * 0.03) - i * 0.08;
                    if (fade <= 0) continue;
                    const sz = 3 + lv * 0.3 + (i % 2);
                    trailGfx.fillStyle(nColors[i % nColors.length], fade);
                    trailGfx.fillRect(Math.round(npx) - sz, Math.round(npy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(npx), Math.round(npy) - sz, 1, sz * 2 + 1);
                    trailGfx.fillStyle(P.white.b, fade * 0.6);
                    trailGfx.fillRect(Math.round(npx) - 1, Math.round(npy) - 1, 2, 2);
                }
            } else if (fxType === 'starlight') {
                // === スターライト：Lvで劇的に派手に ===
                const phase = (time || 0) * 0.004;
                const lv = b._fxLevel || 1;
                const particleN = 3 + lv * 2;
                const baseSz = 3 + lv * 0.8;
                const baseAlpha = 0.45 + lv * 0.07;
                const sColors = lv >= 4
                    ? [P.pink.m, P.gold.m, P.white.b, P.pink.m, P.gold.b, P.white.b, P.pink.b, P.gold.m, P.white.b, P.pink.m, P.gold.m, P.white.b, P.pink.b]
                    : [P.pink.b, P.gold.b, P.white.b, P.pink.b, P.gold.b, P.white.b, P.pink.b, P.gold.b, P.white.b, P.pink.b, P.gold.b, P.white.b, P.pink.b];
                for (let i = 0; i < particleN; i++) {
                    const dist = 8 + i * (12 - lv);
                    const spread = Math.sin(phase * 2.2 + i * 1.8) * (6 + lv * 2);
                    const spx = b.x + nx * dist + (-ny) * spread;
                    const spy = b.y + ny * dist + nx * spread;
                    const fade = baseAlpha - i * 0.05;
                    if (fade <= 0) continue;
                    const c = sColors[i % sColors.length];
                    const sz = baseSz + (i % 2) * 2;
                    trailGfx.fillStyle(c, fade);
                    trailGfx.fillRect(Math.round(spx) - sz, Math.round(spy), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(spx), Math.round(spy) - sz, 1, sz * 2 + 1);
                    if (lv >= 3) {
                        const ds = Math.floor(sz * 0.6);
                        trailGfx.fillStyle(c, fade * 0.4);
                        for (let dd = -ds; dd <= ds; dd++) {
                            trailGfx.fillRect(Math.round(spx) + dd, Math.round(spy) + dd, 1, 1);
                            trailGfx.fillRect(Math.round(spx) + dd, Math.round(spy) - dd, 1, 1);
                        }
                    }
                    trailGfx.fillStyle(P.white.b, fade * 0.7);
                    trailGfx.fillRect(Math.round(spx) - 1, Math.round(spy) - 1, 3, 3);
                }
            } else {
                // === ナックル等：Lvで劇的に派手に ===
                const phase = (time || 0) * 0.003;
                const lv = b._fxLevel || 1;
                const particleN = 3 + lv * 2;       // Lv1=5 → Lv5=13
                const baseSz = 3 + lv;               // Lv1=4 → Lv5=8
                const baseAlpha = 0.45 + lv * 0.07;  // Lv1=0.52 → Lv5=0.8
                const colors = lv >= 4
                    ? [P.gold.m, P.gold.b, P.white.b, P.gold.m, P.gold.b, P.white.b, P.pink.b, P.gold.m, P.white.b, P.gold.b, P.pink.m, P.gold.m, P.white.b]
                    : [P.gold.b, P.gold.m, P.white.b, P.pink.b, P.gold.b, P.white.b, P.gold.m, P.pink.b, P.gold.b, P.white.b, P.gold.m, P.pink.b, P.gold.b];
                for (let i = 0; i < particleN; i++) {
                    const dist = 8 + i * (14 - lv);
                    const spread = Math.sin(phase * 2 + i * 2.3) * (6 + lv * 2);
                    const px = b.x + nx * dist + (-ny) * spread;
                    const py = b.y + ny * dist + nx * spread;
                    const fade = baseAlpha - i * 0.05;
                    if (fade <= 0) continue;
                    const c = colors[i % colors.length];
                    const sz = baseSz + (i % 2) * 2;
                    trailGfx.fillStyle(c, fade);
                    trailGfx.fillRect(Math.round(px) - sz, Math.round(py), sz * 2 + 1, 1);
                    trailGfx.fillRect(Math.round(px), Math.round(py) - sz, 1, sz * 2 + 1);
                    // Lv3以上：斜め十字も追加（星型に）
                    if (lv >= 3) {
                        const ds = Math.floor(sz * 0.6);
                        trailGfx.fillStyle(c, fade * 0.4);
                        for (let dd = -ds; dd <= ds; dd++) {
                            trailGfx.fillRect(Math.round(px) + dd, Math.round(py) + dd, 1, 1);
                            trailGfx.fillRect(Math.round(px) + dd, Math.round(py) - dd, 1, 1);
                        }
                    }
                    trailGfx.fillStyle(P.white.b, fade * 0.7);
                    trailGfx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
                }
            }
        }
    }
}

// ===== 着弾エフェクト（effect_lab_v10_fix準拠 1:1移植） =====

// 描画ヘルパー（generateWeaponTextures内と同じAPI、hit用に再宣言）
function _hpx(g,x,y,color,a=1){ if(a<=0)return; g.fillStyle(color,a); g.fillRect(Math.round(x),Math.round(y),1,1); }
function _hcircle(g,cx,cy,r,color,a=1){ if(r<0.5||a<=0)return; g.fillStyle(color,a); g.fillCircle(cx,cy,r); }
function _hring(g,cx,cy,r,thick,color,a=1){ if(r<1||a<=0)return; g.lineStyle(thick,color,a); g.strokeCircle(cx,cy,r); }
function _htwinkle(g,cx,cy,size,color,a=1){ if(size<1||a<=0)return; g.fillStyle(color,a); g.fillRect(cx-size,cy,size*2+1,1); g.fillRect(cx,cy-size,1,size*2+1); }
function _hstar5(g,cx,cy,oR,iR,color,a=1,rot=0){
    if(oR<1||a<=0)return;
    const pts=[];
    for(let i=0;i<10;i++){const ang=rot-Math.PI/2+i*Math.PI/5;const r=i%2===0?oR:iR;pts.push([cx+Math.cos(ang)*r,cy+Math.sin(ang)*r]);}
    g.fillStyle(color,a); g.beginPath(); g.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<10;i++) g.lineTo(pts[i][0],pts[i][1]);
    g.closePath(); g.fillPath();
}
function _hstarOutline(g,cx,cy,oR,iR,rot=0){
    if(oR<1)return;
    const pts=[];
    for(let i=0;i<10;i++){const ang=rot-Math.PI/2+i*Math.PI/5;const r=i%2===0?oR:iR;pts.push([cx+Math.cos(ang)*r,cy+Math.sin(ang)*r]);}
    g.lineStyle(1,P.outline,0.8); g.beginPath(); g.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<10;i++) g.lineTo(pts[i][0],pts[i][1]);
    g.closePath(); g.strokePath();
}

const _hitEffects = [];
const MAX_HIT_EFFECTS = 30;
const S = BULLET_SCALE; // スケール倍率（effect_lab座標 → ゲーム座標）

function _spawnHitGfx(scene, x, y, drawFn, duration = 300) {
    while (_hitEffects.length >= MAX_HIT_EFFECTS) {
        const old = _hitEffects.shift();
        if (old && old.active) old.destroy();
    }
    const g = scene.add.graphics();
    g.setPosition(x, y);
    g.setDepth(25);
    drawFn(g);
    _hitEffects.push(g);
    // ふわっと広がりながらフェードアウト
    scene.tweens.add({
        targets: g,
        scaleX: 1.8, scaleY: 1.8,
        alpha: 0,
        duration: duration,
        ease: 'Quad.easeOut',
        onComplete: () => g.destroy()
    });
}

export function spawnHitEffect(scene, x, y, fxType) {
    switch (fxType) {
        case 'breaker':    _hitBreaker(scene, x, y); break;
        case 'galaxy':     _hitGalaxy(scene, x, y); break;
        case 'starlight':  _hitStarlight(scene, x, y); break;
        case 'nova':       _hitNova(scene, x, y); break;
        case 'cannon':     _hitCannon(scene, x, y); break;
        case 'fortress':   _hitFortress(scene, x, y); break;
        case 'feather':
        case 'wing':       _hitWing(scene, x, y); break;
        default:           _hitDefault(scene, x, y); break;
    }
}

// --- renderKnuckle f===4 → _hitDefault ---
// 3重リング（gold/white/gold）+ スパークドット
function _hitDefault(scene, x, y) {
    const sR = 5;
    _spawnHitGfx(scene, x, y, (g) => {
        _hring(g, 0, 0, (sR+7)*S, 2*S, P.gold.m, 0.8);
        _hring(g, 0, 0, (sR+4)*S, 1.5*S, P.white.b, 0.6);
        _hring(g, 0, 0, (sR+2)*S, 1*S, P.gold.b, 0.4);
        const sparkN = 5;
        for (let i = 0; i < sparkN; i++) {
            const a = i * (Math.PI * 2 / sparkN);
            _hpx(g, Math.cos(a)*(sR+8)*S, Math.sin(a)*(sR+8)*S, P.gold.b, 0.7);
        }
    }, 300);
}

// --- renderBreaker f===3 (first impact) → _hitBreaker ---
// 多層円 + 2重リング + 散乱星 + twinkle
function _hitBreaker(scene, x, y) {
    const sR = 7;
    _spawnHitGfx(scene, x, y, (g) => {
        const ph = 0; // f=3 → ph=(3-3)/3=0
        const lc = [P.gold.d, P.white.b, P.gold.m, P.pink.m, P.orange.m];
        const mr = (sR + 4) * S;
        for (let l = 0; l < 5; l++) {
            const lr = mr * (1 - l * 0.15) * 0.4;
            const la = 0.7 * (1 - l * 0.08);
            if (lr > 0 && la > 0) _hcircle(g, 0, 0, lr, lc[l], la);
        }
        _hring(g, 0, 0, (sR+4)*S, 2*S, P.gold.m, 0.9);
        _hring(g, 0, 0, (sR+2)*S, 1.5*S, P.white.b, 0.7);
        for (let i = 0; i < 10; i++) {
            const a = i * (Math.PI * 2 / 10) + 0.9;
            const d = (sR + 3) * S;
            const rs = Math.max(0.5, sR * 0.3) * S;
            _hstarOutline(g, Math.cos(a)*d, Math.sin(a)*d, rs+0.3*S, rs*0.38+0.3*S, a);
            _hstar5(g, Math.cos(a)*d, Math.sin(a)*d, rs, rs*0.38,
                i % 2 === 0 ? P.gold.m : P.orange.m, 0.8, a);
        }
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4 + 0.6;
            const d = (sR + 7) * S;
            _htwinkle(g, Math.cos(a)*d, Math.sin(a)*d, (1+i%2)*S, P.gold.b, 0.6);
        }
    }, 400);
}

// --- renderStarlight f===5 → _hitStarlight ---
// 中心circle + ring2重 + 散乱star5 + twinkle
function _hitStarlight(scene, x, y) {
    const sR = 5;
    _spawnHitGfx(scene, x, y, (g) => {
        // 控えめなリング1本（薄め）
        _hring(g, 0, 0, (sR+3)*S, 1*S, P.pink.m, 0.35);
        // twinkleキラキラ4個（星の代わり）
        for (let i = 0; i < 4; i++) {
            const a = i * (Math.PI * 2 / 4) + Math.PI / 4;
            const d = (sR + 3) * S;
            const tc = i % 2 === 0 ? P.pink.b : P.gold.b;
            _htwinkle(g, Math.cos(a)*d, Math.sin(a)*d, (1.5 + i % 2)*S, tc, 0.5);
        }
        // 中心にほんのり白い光
        _hcircle(g, 0, 0, 2*S, P.white.b, 0.3);
    }, 250);
}

// --- renderGalaxy f===5 (first impact) → _hitGalaxy ---
// 白フラッシュ + 多層円 + 3重リング + 散乱star5 + twinkle + 中心星
function _hitGalaxy(scene, x, y) {
    const sR = 5, scatterN = 8, sparkN = 6;
    _spawnHitGfx(scene, x, y, (g) => {
        const ph = 0; // f=5 → (5-5)/3=0
        const lc = [P.purple.d, P.pink.d, P.purple.m, P.pink.m, P.gold.m, P.white.b, P.pink.b];
        const mr = (sR + 5) * S;
        // 白フラッシュ背景
        for (let dy = -sR*2*S; dy <= sR*2*S; dy += S) {
            for (let dx = -sR*2*S; dx <= sR*2*S; dx += S) {
                const d = Math.sqrt(dx*dx + dy*dy);
                if (d < sR*2*S) _hpx(g, dx, dy, P.white.b, 0.15*(1-d/(sR*2*S)));
            }
        }
        for (let l = 0; l < Math.min(5, lc.length); l++) {
            const lr = mr * (1 - l * 0.82 / 5) * 0.35;
            const la = 0.65 * (1 - l * 0.1);
            if (lr > 0 && la > 0) _hcircle(g, 0, 0, lr, lc[l], la);
        }
        _hring(g, 0, 0, (sR+5)*S, 1.5*S, P.gold.m, 0.8);
        _hring(g, 0, 0, (sR+3)*S, 1*S, P.pink.m, 0.7);
        _hring(g, 0, 0, (sR+7)*S, 1*S, P.purple.m, 0.4);
        for (let i = 0; i < scatterN; i++) {
            const a = i * (Math.PI * 2 / scatterN) + 2.0;
            const d = (sR + 3) * S;
            const rs = sR * 0.28 * S;
            if (rs > 0.5) {
                _hstarOutline(g, Math.cos(a)*d, Math.sin(a)*d, rs+0.3*S, rs*0.35+0.3*S, a);
                _hstar5(g, Math.cos(a)*d, Math.sin(a)*d, rs, rs*0.35,
                    i%3===0 ? P.gold.m : (i%3===1 ? P.pink.m : P.purple.b), 0.8, a);
            }
        }
        for (let i = 0; i < sparkN; i++) {
            const a = i * (Math.PI * 2 / sparkN) + 1.25;
            const d = (sR + 7) * S;
            _htwinkle(g, Math.cos(a)*d, Math.sin(a)*d, (1+i%2)*S, i%2===0 ? P.white.b : P.gold.b, 0.55);
        }
        // 中心星
        const fs = sR * 0.8 * S;
        _hstar5(g, 0, 0, fs, fs*0.35, P.white.b, 0.9, 0);
    }, 400);
}

// --- renderNova f===5 → _hitNova ---
// 余韻リング + 全方位ドット
function _hitNova(scene, x, y) {
    const bulletN = 8;
    const sR = 5, maxR = 20;
    _spawnHitGfx(scene, x, y, (g) => {
        const r = maxR * 1.05 * S;
        _hring(g, 0, 0, r, 0.8*S, P.gold.d, 0.2);
        for (let i = 0; i < bulletN; i++) {
            const a = i * (Math.PI * 2 / bulletN);
            _hpx(g, Math.cos(a)*r, Math.sin(a)*r, P.gold.b, 0.35);
        }
    }, 250);
}

// --- renderCannon f===4 → _hitCannon ---
// 2重リング + 4方向ハート（簡易rect表現）
function _hitCannon(scene, x, y) {
    const sR = 5;
    _spawnHitGfx(scene, x, y, (g) => {
        _hring(g, 0, 0, (sR+6)*S, 2*S, P.pink.m, 0.85);
        _hring(g, 0, 0, (sR+3)*S, 1.5*S, P.white.b, 0.6);
        for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2;
            const hx = Math.cos(a) * (sR+5) * S;
            const hy = Math.sin(a) * (sR+5) * S;
            const hs = sR * 0.5 * S;
            // ハート近似（circle2つ+三角）
            _hcircle(g, hx - hs*0.3, hy - hs*0.3, hs*0.5, P.pink.b, 0.75);
            _hcircle(g, hx + hs*0.3, hy - hs*0.3, hs*0.5, P.pink.b, 0.75);
            _hcircle(g, hx, hy + hs*0.2, hs*0.3, P.pink.b, 0.75);
        }
    }, 300);
}

// --- renderFortressClose f===4 / FortressMid f===4 / FortressSnipe f===5 → _hitFortress ---
// 多重リング + twinkle
function _hitFortress(scene, x, y) {
    const sR = 6;
    _spawnHitGfx(scene, x, y, (g) => {
        _hring(g, 0, 0, (sR+8)*S, 2.5*S, P.pink.m, 0.9);
        _hring(g, 0, 0, (sR+4)*S, 2*S, P.pink.b, 0.7);
        _hring(g, 0, 0, (sR+1)*S, 1.5*S, P.white.b, 0.6);
        for (let i = 0; i < 6; i++) {
            const a = i * (Math.PI * 2 / 6);
            const d = (sR + 7) * S;
            _hcircle(g, Math.cos(a)*d, Math.sin(a)*d, sR*0.55*S*0.5, P.pink.m, 0.7);
        }
    }, 300);
}

// --- renderWing f===4 (full spread + rings) → _hitWing ---
// 2重リング + 中心光 + twinkle散乱
function _hitWing(scene, x, y) {
    const mw = 20;
    _spawnHitGfx(scene, x, y, (g) => {
        _hring(g, 0, 0, (mw*0.4)*S, 2*S, P.white.b, 0.6);
        _hring(g, 0, 0, (mw*0.3)*S, 1.5*S, P.gold.m, 0.5);
        _hcircle(g, 0, 0, 6*S, P.white.b, 0.7);
        _hcircle(g, 0, 0, 4*S, P.gold.b, 0.6);
        const sparkNC = 6;
        for (let i = 0; i < sparkNC * 2; i++) {
            const a = i * (Math.PI * 2 / (sparkNC * 2));
            const d = (mw * 0.5 + (i % 3) * 3) * S;
            _htwinkle(g, Math.cos(a)*d, Math.sin(a)*d, (1+i%2)*S,
                i%3===0 ? P.white.b : (i%3===1 ? P.gold.b : P.pink.b), 0.55);
        }
    }, 350);
}
