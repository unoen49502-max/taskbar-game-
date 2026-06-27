// weapon-fx をクラシックスクリプト(game.js)から使えるよう、ESモジュールの公開APIを
// window.WeaponFX にぶら下げるだけの薄いブリッジ。index.html から type="module" で読む。
import * as WFX from '../lib/weapon-fx/index.js';
window.WeaponFX = WFX;
