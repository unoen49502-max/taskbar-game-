/* TBH - 高レア/高個体の「できた！」お祝い演出 (共通オーバーレイ)。
 *
 *  Celebrate.show({ title, subtitle, color, thumb, tier }) で画面中央に
 *  フラッシュ＋リングバースト＋キラキラ＋結果カードのポップを一発出す。
 *  クリックは透過 (pointer-events:none) で、約1.9秒で自動的に消える。
 *  装備合成(高レア)・仲間の進化(=高個体)などから呼ぶ。演出のみでロジックは持たない。
 */
(function (global) {
  let root = null;
  let hideTimer = null;

  const CSS = `
  #celebrateFx{ position:fixed; inset:0; z-index:200; display:none; pointer-events:none;
    align-items:center; justify-content:center; overflow:hidden; }
  #celebrateFx .cbFlash{ position:absolute; inset:0;
    background:radial-gradient(circle at 50% 46%, var(--cb-col,#ffcf3a) 0%, rgba(0,0,0,0) 52%);
    opacity:0; animation:cbFlash 1.7s ease-out forwards; }
  #celebrateFx .cbRing{ position:absolute; left:50%; top:46%; width:120px; height:120px;
    margin:-60px 0 0 -60px; border-radius:50%; border:5px solid var(--cb-col,#ffcf3a);
    opacity:0; animation:cbRing 1.05s cubic-bezier(.2,.7,.3,1) forwards; }
  #celebrateFx .cbRing.d2{ animation-delay:.16s; border-width:3px; }
  #celebrateFx .cbCard{ position:relative; text-align:center; transform:scale(.4); opacity:0;
    animation:cbPop 1.7s cubic-bezier(.18,1.5,.4,1) forwards;
    font-family:"Melonano","MPLUSRounded1c",sans-serif; }
  #celebrateFx .cbThumbWrap{ position:relative; display:inline-block; }
  #celebrateFx .cbThumb{ width:104px; height:104px; object-fit:contain; image-rendering:pixelated;
    filter:drop-shadow(0 0 10px var(--cb-col,#ffcf3a)); }
  #celebrateFx .cbTier{ display:inline-block; margin-bottom:4px; padding:1px 12px; border-radius:999px;
    font-size:13px; font-weight:800; letter-spacing:2px; color:#3a2400;
    background:linear-gradient(180deg,#fff2c2,var(--cb-col,#ffcf3a)); box-shadow:0 0 0 2px rgba(255,255,255,.6); }
  #celebrateFx .cbTitle{ margin-top:5px; font-size:22px; font-weight:900; color:#fff;
    text-shadow:0 0 6px var(--cb-col,#ffcf3a), 1px 1px 0 #7a2447, -1px 1px 0 #7a2447; }
  #celebrateFx .cbSub{ margin-top:2px; font-size:13px; font-weight:800; color:#ffe7f2;
    text-shadow:1px 1px 0 #7a2447; }
  #celebrateFx .cbSpark{ position:absolute; left:50%; top:46%; width:9px; height:9px; margin:-4px 0 0 -4px;
    border-radius:2px; background:var(--sp,#fff); opacity:0; animation:cbSpark 1.15s ease-out forwards;
    box-shadow:0 0 6px currentColor; }
  @keyframes cbFlash{ 0%{opacity:0} 14%{opacity:.85} 100%{opacity:0} }
  @keyframes cbRing{ 0%{opacity:.9; transform:scale(.2)} 100%{opacity:0; transform:scale(3.4)} }
  @keyframes cbPop{ 0%{transform:scale(.4); opacity:0} 12%{transform:scale(1.12); opacity:1}
    24%{transform:scale(1)} 82%{transform:scale(1); opacity:1} 100%{transform:scale(.96); opacity:0} }
  @keyframes cbSpark{ 0%{opacity:0; transform:translate(0,0) scale(.3)}
    18%{opacity:1} 100%{opacity:0; transform:translate(var(--dx),var(--dy)) scale(1)} }
  `;

  function ensure() {
    if (root) return;
    const st = document.createElement('style');
    st.id = 'celebrateFxCss';
    st.textContent = CSS;
    document.head.appendChild(st);
    root = document.createElement('div');
    root.id = 'celebrateFx';
    document.body.appendChild(root);
  }

  // キラキラ粒子を放射状に散らす HTML を作る。
  function sparklesHtml(color) {
    const cols = [color, '#ffffff', '#ffe7a0'];
    let out = '';
    const n = 18;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 120 + Math.random() * 150;
      const dx = Math.round(Math.cos(ang) * dist);
      const dy = Math.round(Math.sin(ang) * dist);
      const c = cols[i % cols.length];
      const delay = (Math.random() * 0.18).toFixed(2);
      const size = (6 + Math.random() * 7).toFixed(0);
      out += '<span class="cbSpark" style="--dx:' + dx + 'px;--dy:' + dy + 'px;--sp:' + c +
        ';color:' + c + ';width:' + size + 'px;height:' + size + 'px;animation-delay:' + delay + 's"></span>';
    }
    return out;
  }

  // opts: { title, subtitle, color, thumb, tier }
  function show(opts) {
    ensure();
    const o = opts || {};
    const color = o.color || '#ffcf3a';
    root.style.setProperty('--cb-col', color);
    const tier = o.tier ? '<div class="cbTier">' + o.tier + '</div>' : '';
    const thumb = o.thumb
      ? '<div class="cbThumbWrap"><img class="cbThumb" src="' + o.thumb + '" alt=""></div>' : '';
    const sub = o.subtitle ? '<div class="cbSub">' + o.subtitle + '</div>' : '';
    root.innerHTML =
      '<div class="cbFlash"></div>' +
      '<div class="cbRing"></div><div class="cbRing d2"></div>' +
      sparklesHtml(color) +
      '<div class="cbCard">' + tier + thumb +
        '<div class="cbTitle">' + (o.title || 'できた！') + '</div>' + sub +
      '</div>';
    root.style.display = 'flex';
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { if (root) { root.style.display = 'none'; root.innerHTML = ''; } }, 1900);
  }

  global.Celebrate = { show };
})(window);
