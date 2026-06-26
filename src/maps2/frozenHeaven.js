window.__MAP_frozenHeaven = function(document, window, requestAnimationFrame){
const W=256,H=128,HOR=72;
/* ---------- helpers ---------- */
const hx=h=>{ if(h.length===4) h='#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3]; return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; };
const hs=a=>'#'+a.map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const A=hx(a),B=hx(b);return hs([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t]);};
const mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};
const R=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x|0,y|0,w,h);};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const bay=(x,y)=>BAY[((y&3)<<2)+(x&3)]/16;
const dp=(g,x,y,a,b,f)=>{R(g,x,y,1,1, bay(x|0,y|0)<f? b:a);};
function ell(g,cx,cy,rx,ry,c){rx=Math.max(0.5,rx);ry=Math.max(0.5,ry);for(let y=-Math.ceil(ry);y<=Math.ceil(ry);y++)for(let x=-Math.ceil(rx);x<=Math.ceil(rx);x++){if((x*x)/(rx*rx)+(y*y)/(ry*ry)<=1)R(g,cx+x,cy+y,1,1,c);}}
const ss=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function mul(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,fn)=>{x=((x%W)+W)%W;fn(x-W);fn(x);fn(x+W);};
const TS=(x,k,p)=>Math.sin(x*(Math.PI*2*k/W)+(p||0));
function vn(cpx,cpy,seed){const nx=Math.round(W/cpx);const sm=t=>t*t*(3-2*t);
  const hash=(i,j)=>{i=((i%nx)+nx)%nx;let n=(Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(seed,2246822519))>>>0; n=Math.imul(n^(n>>>13),1274126177)>>>0;return ((n^(n>>>16))>>>0)/4294967296;};
  return (x,y)=>{const fx=x/cpx,fy=y/cpy,ix=Math.floor(fx),iy=Math.floor(fy),tx=sm(fx-ix),ty=sm(fy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1); return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;};}
const depth=y=>Math.pow(ss(HOR,H,y),0.85);

/* ---------- palette ---------- */
const P={
  skyTop:'#28315e', skyMid:'#3f5d97', skyLow:'#86b2d8', skyHor:'#d2e6f4',
  aurG:'#7ce8b0', aurC:'#6ad4ec', aurP:'#c89ae8', star:'#eaf4ff',
  cloudHi:'#eef6fc', cloud:'#c4dcee', cloudSh:'#9ab8d4', haze:'#aecce2',
  peak:'#8aa8cc', peakSh:'#5e7ca4', peakHi:'#c0d6ea',
  iceHi:'#eafaff', ice:'#aadcee', iceMid:'#7cbcdc', iceSh:'#4a7ca8', iceDeep:'#305680', iceCore:'#d2f0fb',
  snowHi:'#f6fcff', snow:'#dbeaf6', snowMid:'#bcd4e8', snowSh:'#8eaece', snowDeep:'#647e9e', snowSpark:'#ffffff',
  patchIce:'#9fd0e8', patchHi:'#d4f2fc', patchSh:'#5e8eb4',
  blob:'#2a2742', blobIce:'#7088ac', blobFrost:'#cfe2f0', blobEye:'#ff6a52', blobEyeHot:'#ffd0a0',
  halo:'#fbecc8', frzFlower:'#bfe6f4', frzFlowerC:'#eaf8ff'
};

/* ================= SKY : the sky (空) — toggle this layer off to remove the sky ================= */
const AUR=[{y:58,k:2,amp:3,h:6,col:P.aurG,ph:0.0},{y:62,k:3,amp:3,h:5,col:P.aurC,ph:1.5},{y:55,k:2,amp:4,h:5,col:P.aurP,ph:3.0}];
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  // twilight gradient
  const stops=[[0,P.skyTop],[0.42,P.skyMid],[0.74,P.skyLow],[1,P.skyHor]];
  const col=ty=>{ for(let i=0;i<stops.length-1;i++){ if(ty>=stops[i][0]&&ty<=stops[i+1][0]){ const f=(ty-stops[i][0])/(stops[i+1][0]-stops[i][0]); return mix(stops[i][1],stops[i+1][1],f);} } return P.skyHor; };
  for(let y=0;y<=HOR;y++){ const c0=col(y/HOR),c1=col((y+1)/HOR); for(let x=0;x<W;x++) dp(g,x,y,c0,c1,0.5); }
  for(let y=HOR+1;y<H;y++){ for(let x=0;x<W;x++) R(g,x,y,1,1,P.skyHor); }   // below horizon stays sky-coloured (covered by ground anyway)
  // stars
  const rs=mul(31); for(let i=0;i<40;i++){ const x=rs()*W, y=rs()*46; if(rs()<0.7)R(g,x,y,1,1,mix(P.star,P.skyMid,rs()*0.5)); }
  // pale frozen halo (celestial sun)
  const hxp=58,hyp=49; for(let r=12;r>=0;r--){ g.globalAlpha=0.5; ell(g,hxp,hyp,r,r,mix(P.skyLow,P.halo,ss(12,0,r)*0.7)); } g.globalAlpha=1; ell(g,hxp,hyp,3,3,P.halo);
  // (aurora moved to far — drawn live in compose, anchored to far so it survives sky removal)
  // frozen cloud banks at the horizon (part of the sky)
  function cloud(cx,cy,w,hzT){ const c=mix(P.cloud,P.haze,hzT);
    wrap(cx,x=>{ ell(g,x,cy,w,w*0.42,c); ell(g,x-w*0.55,cy+1,w*0.58,w*0.32,c); ell(g,x+w*0.5,cy+1,w*0.52,w*0.3,c);
      ell(g,x-w*0.2,cy-w*0.22,w*0.5,w*0.32,mix(c,P.cloudHi,0.5)); }); }
  cloud(50,HOR-3,14,0.4); cloud(150,HOR-2,18,0.3); cloud(220,HOR-3,12,0.45);
})();

/* ================= FAR : distant ice peaks (terrain — stays when sky is removed) ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  function peaks(baseY,cones,hzT,rim){ const T=c=>mix(c,P.haze,hzT);
    for(let x=0;x<W;x++){ let h=2+1.5*TS(x,3,0.4);
      for(const c of cones){ let best=0; for(const o of[-W,0,W]){ const dx=x-(c[0]+o); const hw=c[2];
        if(Math.abs(dx)<hw){ best=Math.max(best, c[1]*(1-Math.abs(dx)/hw)); } } h=Math.max(h,best); }
      const ty=baseY-Math.round(h);
      for(let y=ty;y<=baseY+2;y++){ const t=(y-ty)/Math.max(1,baseY+2-ty); R(g,x,y,1,1,mix(T(P.peakHi),T(P.peakSh),t)); }
      R(g,x,ty,1,1,mix(T(P.peakHi),rim,0.5)); }
  }
  peaks(HOR, [[40,18,22],[120,20,26],[210,16,20]], 0.5, P.aurC);
  peaks(HOR+1, [[80,12,30],[170,14,28],[20,9,18]], 0.66, P.aurG);
})();

/* ================= MID : ice pillars + frozen ruins + ice-crystal clusters (fills vertical band) ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function icePillar(cx,baseY,topY,w,tint){ wrap(cx,x=>{
    for(let y=topY;y<=baseY;y++)for(let dx=-w;dx<=w;dx++){ const rx=dx/w;
      let c=mix(P.iceMid,P.iceHi,ss(0.5,-1,rx)); c=mix(c,P.iceSh,ss(0.3,1,rx)*0.8); if(Math.abs(rx)<0.22)c=mix(c,P.iceCore,0.32);
      if(((y*2+dx*7)%11)===0) c=mix(c,P.iceHi,0.25); R(g,x+dx,y,1,1,c);}
    for(let y=topY;y<=baseY;y++)R(g,x-w,y,1,1,mix(P.iceHi,tint,0.35));            // aurora rim light
    // faceted top
    for(let i=0;i<w*2;i++){const yy=topY-i; const hw=w-Math.round(i*0.6); if(hw<0)break; for(let dx=-hw;dx<=hw;dx++){const rx=dx/Math.max(1,hw); let c=mix(P.iceMid,P.iceHi,ss(0.4,-1,rx)); if(Math.abs(rx)<0.3)c=mix(c,P.iceCore,0.4); R(g,x+dx,yy,1,1,c);} }
    R(g,x,topY-w*2,1,2,P.snowSpark);
  }); }
  function iceCrystal(cx,baseY,h,w,tint){ wrap(cx,x=>{
    for(let i=0;i<h;i++){ const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.ice,P.iceHi,ss(0.3,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.7); if(Math.abs(rx)<0.25)c=mix(c,P.iceCore,0.4); R(g,x+dx,y,1,1,c);} }
    for(let i=0;i<h;i++){const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t));R(g,x-half,y,1,1,mix(P.iceHi,tint,0.4));}
    R(g,x,baseY-h,1,1,P.snowSpark);
  }); }
  // frozen heavenly ruin: a broken ice arch / pillar pair
  function ruin(cx){ wrap(cx,x=>{ icePillarLocal(x,-20); icePillarLocal(x+18,-15);
    function icePillarLocal(px,h2){ for(let y=HOR;y>HOR+h2;y--)for(let dx=-2;dx<=2;dx++){const rx=dx/2; let c=mix(P.iceMid,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.3,1,rx)*0.7); R(g,px+dx,y,1,1,c);} R(g,px-2,HOR+h2,1,-h2,mix(P.iceHi,P.aurP,0.3)); }
  }); }

  // clusters (rest areas between)
  icePillar(40,HOR+2,59,4,P.aurC);
  iceCrystal(58,HOR+3,12,4,P.aurG); iceCrystal(50,HOR+3,8,3,P.aurC);
  ruin(150);
  icePillar(176,HOR+2,61,5,P.aurP);
  iceCrystal(192,HOR+3,10,4,P.aurC); iceCrystal(200,HOR+3,7,3,P.aurG);
  icePillar(232,HOR+2,59,4,P.aurC);
  iceCrystal(112,HOR+3,9,3,P.aurG);
})();

/* ================= NEAR : big foreground ice formation + frosted crystals ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  function bigCrystal(cx,baseY,h,w,tint){ wrap(cx,x=>{
    for(let i=0;i<h;i++){ const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t*0.85));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.ice,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.75); c=mix(c,P.iceDeep,ss(0.6,1,rx)*0.4);
        if(Math.abs(rx)<0.2)c=mix(c,P.iceCore,0.5); if(((y+dx*5)%8)===0)c=mix(c,P.iceHi,0.25); R(g,x+dx,y,1,1,c);} }
    for(let i=0;i<h;i++){const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t*0.85));R(g,x-half,y,1,1,mix(P.iceHi,tint,0.5));}
    R(g,x,baseY-h,1,2,P.snowSpark);
  }); }
  // foreground cluster left + a couple on right edge
  bigCrystal(20,H-1,30,7,P.aurC); bigCrystal(30,H-1,20,5,P.aurG); bigCrystal(12,H-1,16,4,P.aurP);
  bigCrystal(238,H-1,26,6,P.aurC); bigCrystal(248,H-1,18,4,P.aurG);
})();

/* ================= GND : snowfield (relief + lighting + foreshortening) + ice patches + frozen flowers + ice blocks/ruins ================= */
let SPK=[];
const gndC=mk();(function(){
  const g=gndC.getContext('2d'); const BOT=H;
  const Ymap=new Float32Array(BOT+2); { let acc=0; for(let y=0;y<=BOT+1;y++){ const d=depth(Math.max(HOR+1,y)); Ymap[y]=acc; acc+=0.5+(1-d)*1.8; } }
  function YY(y){ y=Math.max(0,Math.min(BOT,y)); const i=y|0,f=y-i; return Ymap[i]+(Ymap[i+1]-Ymap[i])*f; }
  const n1=vn(16,9,710), n2=vn(8,7,221), n3=vn(32,5,99);
  function hf(x,y){ const Y=YY(y), d=depth(y);
    return n1(x,Y*0.85)*1.0 + n2(x,Y*1.5+5)*0.5*(0.4+0.6*d) + n3(x,Y*2.6+9)*0.2*Math.max(0,d-0.05)
         + 0.16*Math.sin(Y*0.32 + n1(x,1.2)*6)*(0.3+0.7*d);   // wind drifts
  }
  const crestY=new Array(W); for(let x=0;x<W;x++) crestY[x]=HOR+Math.round(1.4*TS(x,3)+1.0*TS(x,7,1));
  const TH=0.34;
  for(let y=HOR;y<BOT;y++){ const d=depth(y), hz=ss(HOR+20,HOR,y), con=0.5+d*1.0;
    let base=mix(mix(P.snowMid,P.snow,d),P.haze,hz*0.4);
    for(let x=0;x<W;x++){ if(y<crestY[x])continue;
      const h0=hf(x,y);
      if(h0<TH){ // exposed wind-blown ice patch (smooth, sheened)
        const k=(TH-h0)/TH; let c=mix(P.patchIce,P.patchHi,ss(0.2,1,k)*0.5); c=mix(c,P.patchSh,ss(0.65,1,k)*0.5); c=mix(c,P.haze,hz*0.4);
        if(k>0.85)c=mix(c,P.patchHi,0.3);                              // bright sheen center
        R(g,x,y,1,1,c);
        if(hf(x,y-1)>=TH) R(g,x,y,1,1,mix(c,P.snowHi,0.45));           // lit rim where snow meets ice
      } else {
        const e=0.9, gx=hf(x+e,y)-hf(x-e,y), gy=hf(x,y+e)-hf(x,y-e); let light=-(gx*0.9+gy*1.1)*con;
        if(hf(x,y-1.6)-h0>0.7) light-=0.7*con;
        let c= light>0.5?mix(base,P.snowHi,0.7): light>0.16?mix(base,P.snowHi,0.4): light>-0.16?base: light>-0.5?mix(base,P.snowSh,0.5):mix(base,P.snowDeep,0.55);
        dp(g,x,y,c,mix(c,base,0.3),0.5);
      }
    } }
  // collect sparkle spots on bright snow
  const sr=mul(404); for(let i=0;i<70;i++){ const x=Math.round(sr()*W), y=Math.round(HOR+6+sr()*(H-HOR-6)); if(hf(x,y)>=TH) SPK.push({x,y,ph:sr()*6.28}); }

  // frozen flowers (zone-1 callback) — ice-crystal blossoms, clustered
  function frzFlower(x,y){ wrap(x,xx=>{
    R(g,xx,y-1,1,1,P.frzFlower);R(g,xx,y+1,1,1,P.frzFlower);R(g,xx-1,y,1,1,P.frzFlower);R(g,xx+1,y,1,1,P.frzFlower);
    R(g,xx-1,y-1,1,1,mix(P.frzFlower,P.iceHi,0.4));R(g,xx+1,y+1,1,1,mix(P.frzFlower,P.iceHi,0.4)); R(g,xx,y,1,1,P.frzFlowerC); }); }
  const surf=x=>crestY[((x%W)+W)%W]+Math.round((H-crestY[((x%W)+W)%W])*0.4);
  const FCL=[36,100,168,224]; FCL.forEach((cx,ci)=>{ const s=mul(500+ci*41); const n=2+(s()*3|0);
    for(let k=0;k<n;k++){ const fx=cx+Math.round((s()-0.5)*22); frzFlower(fx, surf(fx)+Math.round((s()-0.5)*6)); } });

  // small ice sprigs sticking up from snow (clusters)
  function sprig(x,baseY,h){ wrap(x,xx=>{ for(let i=0;i<h;i++)R(g,xx,baseY-i,1,1,mix(P.ice,P.iceHi,i/h)); R(g,xx-1,baseY-Math.round(h*0.6),1,1,P.ice); R(g,xx+1,baseY-Math.round(h*0.4),1,1,P.ice); R(g,xx,baseY-h,1,1,P.snowSpark); }); }
  [30,108,178,232].forEach((cx,ci)=>{ const s=mul(800+ci*17); for(let k=0;k<2+(s()*2|0);k++){ const sx=cx+Math.round((s()-0.5)*16); sprig(sx, crestY[((sx%W)+W)%W]+Math.round((H-HOR)*0.45), 3+(s()*3|0)); } });

  // ice blocks (氷塊) and a frozen ruin sitting in the snow, clustered
  const surfB=x=>crestY[((x%W)+W)%W]+Math.round((H-crestY[((x%W)+W)%W])*0.5);
  function iceBlock(cx,w,h){ const base=surfB(cx); wrap(cx,x=>{
    const hwf=t=> w*(0.22+0.78*Math.sqrt(Math.max(0,t)));            // convex wedge: narrow top -> wide base
    for(let dy=0;dy<h;dy++){ const t=dy/h; const half=Math.round(hwf(t));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half);
        let c=mix(P.ice,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.7); c=mix(c,P.iceDeep,ss(0.7,1,rx)*0.4);
        if(Math.abs(rx)<0.28)c=mix(c,P.iceCore,0.42);
        if(((dy*2+(dx<0?0:5))%9)<2)c=mix(c,P.iceHi,0.18);            // facet bands
        R(g,x+dx,base-h+dy,1,1,c);} }
    const topw=Math.round(hwf(0.04)); for(let dx=-topw;dx<=topw;dx++) R(g,x+dx,base-h,1,1,mix(P.iceHi,P.snowHi,0.5)); // frost cap
    R(g,x,base-h-1,1,1,P.snowSpark);
    for(let dy=0;dy<h;dy++){ const half=Math.round(hwf(dy/h)); R(g,x-half,base-h+dy,1,1,mix(P.iceHi,P.aurC,0.45)); }   // aurora rim
    g.globalAlpha=0.25; ell(g,x,base+1,Math.round(hwf(1)),2,P.snowDeep); g.globalAlpha=1;                              // embedded shadow
  }); }
  function ruinBlock(cx){ const base=surfB(cx); const h=15; wrap(cx,x=>{
    for(let dy=0;dy<h;dy++){ for(let dx=-4;dx<=4;dx++){ const rx=dx/4;
      let c=mix(P.iceMid,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.3,1,rx)*0.7); if(((dy+dx*5)%7)===0)c=mix(c,P.iceHi,0.22); R(g,x+dx,base-dy,1,1,c);} }
    // broken jagged top
    R(g,x-3,base-h,2,1,P.iceHi); R(g,x+1,base-h+1,2,1,P.iceHi); R(g,x-1,base-h-1,2,1,P.iceCore);
    for(let dx=-4;dx<=4;dx++) R(g,x+dx,base-h+ (dx<0?0:1),1,1,mix(P.iceHi,P.snowHi,0.5));  // snow on the break
    R(g,x-4,base-Math.round(h*0.5),1,1,mix(P.iceHi,P.aurP,0.4));        // aurora rim
    // a leaning shard beside it
    for(let i=0;i<8;i++){ R(g,x+5+Math.round(i*0.4),base-i,2,1,mix(P.iceMid,P.iceHi,i/8)); }
    g.globalAlpha=0.25; ell(g,x,base+1,8,2,P.snowDeep); g.globalAlpha=1;
  }); }
  iceBlock(74,8,9); iceBlock(86,5,6);
  ruinBlock(150);
  iceBlock(206,9,10); iceBlock(216,5,5);
})();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.05,far:0.16,mid:0.42,near:0.66,gnd:1.0};
const SPEED=14;
const show={sky:0,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function aurora(g,t,cam){                          // flowing aurora curtains (far-anchored)
  g.globalCompositeOperation='lighter';
  for(let bi=0;bi<AUR.length;bi++){ const a=AUR[bi];
    for(let x=0;x<W;x++){ const wx=x+cam*spd.far;
      const ray=Math.pow(0.5+0.5*Math.sin(wx*0.25+t*0.6+bi*2),2);          // fine vertical rays
      const cy=a.y + a.amp*Math.sin((x/W)*a.k*6.283 + a.ph + t*0.3);        // undulating curtain
      for(let dy=-a.h;dy<=a.h;dy++){ const v=1-Math.abs(dy)/a.h; const al=0.20*v*v*(0.25+0.75*ray);
        if(al>0.01){ g.globalAlpha=al; R(g,x,(cy+dy)|0,1,1,a.col);} } }
  }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
const SNOW=[]; { const r=mul(202); for(let i=0;i<60;i++) SNOW.push({x:r()*W,y:r()*H,sp:6+r()*12,sw:0.4+r()*1.2,ph:r()*6.28,sz:r()<0.3?2:1,dep:r()<0.5?spd.near:spd.mid}); }
function snowfall(g,t,cam){
  for(const s of SNOW){ const y=((s.y + t*s.sp)%H+H)%H; const x=((s.x - cam*s.dep + Math.sin(t*s.sw+s.ph)*4)%W+W)%W;
    if(y<48)continue; g.globalAlpha=0.5+0.4*Math.sin(t*1.5+s.ph); R(g,x|0,y|0,s.sz,s.sz,P.snowHi); }
  g.globalAlpha=1;
}
function glints(g,t,cam){                          // ice/snow sparkle twinkle (gnd-anchored)
  g.globalCompositeOperation='lighter';
  for(let i=0;i<SPK.length;i+=1){ const s=SPK[i]; let sx=((s.x-cam*spd.gnd)%W+W)%W; const tw=Math.sin(t*3+s.ph);
    if(tw>0.7){ g.globalAlpha=(tw-0.7)/0.3; wrap(sx,X=>{R(g,X|0,s.y,1,1,P.snowSpark); if(tw>0.92){R(g,X|0,s.y-1,1,1,P.snowSpark);R(g,X|0,s.y+1,1,1,P.snowSpark);R(g,X-1,s.y,1,1,P.snowSpark);R(g,X+1,s.y,1,1,P.snowSpark);}}); } }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.far)aurora(mg,t,cam);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
  glints(mg,t,cam);
  snowfall(mg,t,cam);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
