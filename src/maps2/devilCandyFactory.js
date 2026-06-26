window.__MAP_devilCandyFactory = function(document, window, requestAnimationFrame){
const W=256,H=128;
/* ---------- helpers ---------- */
const hx=h=>{ if(h.length===4) h='#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3];
  return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]; };
const hs=a=>'#'+a.map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const A=hx(a),B=hx(b);return hs([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t]);};
const mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};
const R=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x|0,y|0,w,h);};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const bay=(x,y)=>BAY[((y&3)<<2)+(x&3)]/16;
const dp=(g,x,y,a,b,f)=>{R(g,x,y,1,1, bay(x|0,y|0)<f? b:a);};
function ell(g,cx,cy,rx,ry,c){rx=Math.max(0.5,rx);ry=Math.max(0.5,ry);for(let y=-Math.ceil(ry);y<=Math.ceil(ry);y++)for(let x=-Math.ceil(rx);x<=Math.ceil(rx);x++){if((x*x)/(rx*rx)+(y*y)/(ry*ry)<=1)R(g,cx+x,cy+y,1,1,c);}}
function ringEll(g,cx,cy,rx,ry,c){rx=Math.max(0.5,rx);ry=Math.max(0.5,ry);for(let a=0;a<64;a++){const an=a/64*6.283;R(g,Math.round(cx+Math.cos(an)*rx),Math.round(cy+Math.sin(an)*ry),1,1,c);}}
const ss=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function mul(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,fn)=>{x=((x%W)+W)%W;fn(x-W);fn(x);fn(x+W);};
const TS=(x,k,p)=>Math.sin(x*(Math.PI*2*k/W)+(p||0));
function vn(cpx,cpy,seed){const nx=Math.round(W/cpx);const sm=t=>t*t*(3-2*t);
  const hash=(i,j)=>{i=((i%nx)+nx)%nx;let n=(Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(seed,2246822519))>>>0;
    n=Math.imul(n^(n>>>13),1274126177)>>>0;return ((n^(n>>>16))>>>0)/4294967296;};
  return (x,y)=>{const fx=x/cpx,fy=y/cpy,ix=Math.floor(fx),iy=Math.floor(fy),tx=sm(fx-ix),ty=sm(fy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);
    return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;};}

/* ---------- palette ---------- */
const P={
  wallTop:'#1a1628', wallMid:'#241f38', wallLow:'#2c2744',
  stone:'#35314c', stoneHi:'#4e4a6a', stoneSh:'#1e1a2e', stoneLit:'#625e82', stoneWarm:'#443a52', haze:'#2a2642', grout:'#141220',
  skyNight:'#152038', moon:'#b4c4ea', moonCore:'#eef2fc', shaft:'#9fb6e6',
  flame:'#ffd06a', flameHot:'#fff2c8', flameLow:'#ff8a3a', candleGlow:'#ffb45a', wax:'#e6dcc8', waxSh:'#b09a86',
  potG:'#7ee84a', potGdk:'#356f1e', potGhot:'#d6ff9a',
  potM:'#e85aa8', potMdk:'#9a2868',
  glass:'#9ab6c8', glassHi:'#cfe6ee', glassSh:'#586e7e',
  brass:'#c89a52', brassHi:'#ecc67c', brassSh:'#6e5026', rivet:'#8a6a36',
  blood:'#8e1626', bloodHi:'#c2303e', bloodSh:'#540e18',
  gold:'#d8b048', goldHi:'#f4dc8c', goldSh:'#90701e',
  marbleL:'#bcb6cc', marbleD:'#3c3850', marbleGrime:'#564f6c', marbleVein:'#6a6486',
  blob:'#150f1d', blobSheen:'#34284a', blobEye:'#ff5a44', blobEyeHot:'#ffd0a0',
  mote:'#a8e07a', web:'#5e5870', smoke:'#272336'
};

/* layout */
const CEIL=50, FH=96;
const VATS=[], CANDLES=[], MEDAL=[];

/* ================= SKY : droppable ambient backdrop (occluded by far's wall; safe to remove in-game) ================= */
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  for(let y=0;y<H;y++){ let c=mix(P.wallTop,P.wallLow,ss(0,H,y)); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.stoneSh,0.2),0.5); }
})();

/* ================= FAR : FULL gothic backdrop (wall+cornice+windows+banners+colonnade+gargoyles+chandelier) — survives sky removal ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  // ---- wall masonry ----
  for(let y=0;y<H;y++){ let c=y<58?mix(P.wallTop,P.wallMid,ss(0,58,y)):mix(P.wallMid,P.wallLow,(y-58)/(H-58));
    for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.stoneSh,0.16),0.5+0.4*Math.sin(x*0.4+y)); }
  for(let y=CEIL+8;y<FH;y+=7){ for(let x=0;x<W;x++) R(g,x,y,1,1,mix(P.wallMid,P.grout,0.45));
    const off=(((y/7)|0)&1)?8:0; for(let x=off;x<W;x+=16) R(g,x,y,1,6,mix(P.wallMid,P.grout,0.3)); }
  // ---- ceiling cornice / dentils ----
  for(let y=CEIL;y<=CEIL+4;y++){ for(let x=0;x<W;x++){ let c=mix(P.stoneHi,P.stone,(y-CEIL)/4); dp(g,x,y,c,mix(c,P.stoneSh,0.2),0.5);} }
  for(let x=0;x<W;x+=4){ R(g,x,CEIL+4,2,2,P.stoneSh); R(g,x,CEIL+4,2,1,P.stoneLit); }
  R(g,0,CEIL-1,W,1,P.stoneSh); R(g,0,CEIL+6,W,1,P.stoneSh); R(g,0,CEIL+1,W,1,P.stoneLit);
  // ---- pointed-arch windows (moonlight glow + tracery + cobweb) ----
  function archWin(cx,sillY,w,h,withMoon){
    wrap(cx,x=>{
      const archH=Math.round(w*1.4), apexY=sillY-h-archH;
      for(let y=sillY;y>sillY-h;y--){ const gy=(sillY-y)/(h+archH);
        for(let dx=-w+1;dx<=w-1;dx++){ let c=mix(P.skyNight,P.moon,ss(0,0.9,gy)*0.85); dp(g,x+dx,y,c,mix(c,P.moon,0.3),0.5);} }
      for(let u=0;u<archH;u++){ const y=sillY-h-u,t=u/archH,half=Math.round((w-1)*Math.pow(1-t,0.75));
        for(let dx=-half;dx<=half;dx++){ let c=mix(P.skyNight,P.moon,ss(0,0.6,(sillY-y)/(h+archH))); dp(g,x+dx,y,c,mix(c,P.moon,0.3),0.5);} }
      for(let y=apexY;y<=sillY;y++){ let half; if(y>sillY-h)half=w; else{const t=((sillY-h)-y)/archH;half=Math.round((w-1)*Math.pow(1-t,0.75))+1;}
        R(g,x-half-1,y,2,1,P.stoneSh); R(g,x+half,y,2,1,P.stoneLit); }
      R(g,x-w-2,sillY,(w+2)*2,2,P.stoneSh); R(g,x-w-2,sillY,(w+2)*2,1,P.stoneLit);
      for(let y=sillY-h+2;y<sillY;y+=5) R(g,x-w+1,y,(w-1)*2,1,mix(P.stoneSh,P.moon,0.25));
      R(g,x,apexY+archH,1,h,mix(P.stoneSh,P.moon,0.3));
      const qy=apexY+archH-Math.round(archH*0.5);
      [[0,-2],[0,2],[-2,0],[2,0]].forEach(d=>ringEll(g,x+d[0],qy+d[1]*0.7,1.6,1.4,mix(P.stoneSh,P.moon,0.35)));
      if(withMoon){ ell(g,x,apexY+2,3,3,P.moonCore); ell(g,x+1,apexY+3,1.5,1.5,P.moon); }
      g.globalAlpha=0.5; for(let k=0;k<5;k++){R(g,x-w+1+k,sillY-h-archH+2+k,1,1,P.web);R(g,x-w+1,sillY-h-archH+2+k*1.4,1,1,P.web);} g.globalAlpha=1;
    });
  }
  archWin(40,88,7,16,false); archWin(128,88,9,20,true); archWin(212,88,7,16,false);
  // ---- distant alembic silhouettes (behind colonnade) ----
  const hz=0.22, T=c=>mix(c,P.haze,hz);
  function alembic(cx,baseY,h){ wrap(cx,x=>{ ell(g,x,baseY-4,4,4,T(P.glassSh)); R(g,x-1,baseY-h,2,h-4,T(P.glassSh)); R(g,x-3,baseY,6,1,T(P.stoneSh)); }); }
  alembic(36,FH-2,16); alembic(184,FH-2,18);
  // ---- blood-red heraldic banners ----
  function banner(cx){ wrap(cx,x=>{ const topY=CEIL+5, botY=86, w=6;
    for(let y=topY;y<=botY;y++){ const t=(y-topY)/(botY-topY); let inner=-1; if(t>0.85)inner=Math.round((t-0.85)/0.15*(w-1));
      for(let dx=-w;dx<=w;dx++){ if(inner>=0&&Math.abs(dx)<inner)continue; const rx=dx/w;
        let c=mix(P.bloodHi,P.blood,ss(-1,0.4,rx)); c=mix(c,P.bloodSh,ss(0.4,1,rx)*0.8); if(((dx+30)%4===0))c=mix(c,P.bloodSh,0.35);
        R(g,x+dx,y,1,1,c);} }
    R(g,x-w-1,topY-1,(w+1)*2,2,P.gold); R(g,x-w-1,topY+1,(w+1)*2,1,P.goldSh);
    ell(g,x,topY+16,2,3,P.gold); R(g,x,topY+15,1,2,P.bloodHi);
  }); }
  banner(84); banner(172);
  // ---- gothic colonnade (in front of wall/banners; light haze) ----
  const colX=[16,64,112,160,208,248];
  function col(cx,topY,baseY,w){ wrap(cx,x=>{
    for(let y=topY;y<=baseY;y++)for(let dx=-w;dx<=w;dx++){ const rx=dx/w; let c=mix(T(P.stoneHi),T(P.stone),ss(-1,1,rx)); c=mix(c,T(P.stoneSh),ss(0.4,1,rx)*0.7);
      if(Math.abs(dx)===0)c=mix(c,T(P.stoneSh),0.25); R(g,x+dx,y,1,1,c);}
    R(g,x-w-2,topY,(w+2)*2,2,T(P.stoneHi)); R(g,x-w-2,topY+2,(w+2)*2,1,T(P.stoneSh));
    R(g,x-w-2,baseY-1,(w+2)*2,2,T(P.stoneSh)); }); }
  for(const cx of colX) col(cx,CEIL+9,FH-1,3);
  for(let i=0;i<colX.length;i++){ const a=colX[i], b=colX[(i+1)%colX.length]; let span=(b-a+W)%W; if(span>60)continue; const mid=a+span/2;
    for(let s=-span/2;s<=span/2;s++){ const t=Math.abs(s)/(span/2); const y=Math.round(CEIL+9 - (1-t*t)*7);
      wrap(mid+s,x=>{ R(g,x,y,1,2,T(P.stoneSh)); R(g,x,y-1,1,1,T(P.stone)); }); } }
  function gargoyle(cx,baseY,sc){ wrap(cx,x=>{ const c=T(P.stoneSh);
    ell(g,x,baseY-3*sc,3*sc,2.4*sc,c); ell(g,x,baseY-5*sc,2*sc,1.9*sc,c);
    R(g,x-2*sc,baseY-7*sc,1,2,c); R(g,x+2*sc-1,baseY-7*sc,1,2,c);
    R(g,x-4*sc,baseY-5*sc,2,4*sc,c); R(g,x+3*sc-1,baseY-5*sc,2,4*sc,c);
    R(g,x-1*sc,baseY-5*sc,1,1,mix(P.blobEye,P.haze,hz)); R(g,x+sc-1,baseY-5*sc,1,1,mix(P.blobEye,P.haze,hz));
    R(g,x-3*sc,baseY,6*sc,1,c); }); }
  gargoyle(64,CEIL+9,1); gargoyle(208,CEIL+9,1.1);
  // ---- chandelier (frontmost in far); candles anchored to far ----
  wrap(128,x=>{ R(g,x,CEIL+5,1,11,P.stoneSh);
    ringEll(g,x,68,10,3,P.brassSh); R(g,x-10,68,21,1,P.brass); R(g,x-10,69,21,1,P.brassSh);
    ell(g,x,71,2,1,P.brassSh);
    for(let dx=-10;dx<=10;dx+=5){ R(g,x+dx-1,64,2,4,P.wax); R(g,x+dx-1,64,2,1,P.waxSh);
      CANDLES.push({x:128+dx,y:63,sc:0.85,anchor:'far'}); } });
})();
/* ================= MID : potion vats + glass tubing + framing pillars (hero, polished) ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function pillar(cx,w){ wrap(cx,x=>{ for(let y=CEIL+2;y<=FH+1;y++)for(let dx=-w;dx<=w;dx++){ const rx=dx/w;
      let c=mix(P.stoneLit,P.stone,ss(-1,0.7,rx)); c=mix(c,P.stoneSh,ss(0.3,1,rx)*0.8);
      if(Math.abs(dx)%3===0&&Math.abs(dx)<w-1)c=mix(c,P.stoneSh,0.3); R(g,x+dx,y,1,1,c);}
    R(g,x-w-2,CEIL,(w+2)*2,3,P.stoneHi); R(g,x-w-2,CEIL+3,(w+2)*2,1,P.stoneSh);          // capital
    R(g,x-w-3,CEIL+2,1,2,P.stoneSh); R(g,x+w+2,CEIL+2,1,2,P.stoneSh);                     // capital volutes
    R(g,x-w-2,FH-2,(w+2)*2,3,P.stoneSh); R(g,x-w-1,FH-3,(w+1)*2,1,P.stoneLit); }); }       // base
  pillar(20,5); pillar(236,5);

  function cauldron(cx,baseY,r,glow,gdk){
    wrap(cx,x=>{
      for(let dy=0;dy<=r;dy++){ const half=Math.round(Math.sqrt(Math.max(0,r*r-(r-dy)*(r-dy)))*1.15);
        for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.brass,P.brassSh,ss(-0.2,1,rx)); c=mix(c,P.brassHi,ss(0.2,-1,rx)*0.6);
          R(g,x+dx,baseY-r+dy+r*0.5,1,1,c);} }
      R(g,x-r-1,baseY-r*0.5,(r+1)*2,2,P.brassHi); R(g,x-r-1,baseY-r*0.5+1,(r+1)*2,1,P.brassSh);     // rim
      for(let dx=-r+2;dx<=r-2;dx+=4) R(g,x+dx,baseY+r*0.2,1,1,P.rivet);                              // rivets
      R(g,x-r,baseY-r*0.1,r*2,1,P.brassSh);                                                          // band
      R(g,x-r+2,baseY+r*0.5,3,3,P.brassSh); R(g,x+r-4,baseY+r*0.5,3,3,P.brassSh);                    // legs
      ell(g,x,baseY+r*0.5+2,r*0.7,2,mix(P.flameLow,P.flame,0.4));                                    // brazier
    });
    VATS.push({x:cx,y:Math.round(baseY-r*0.5+1),r:r-1,glow,gdk});
  }
  function flask(cx,baseY,r,glow){
    wrap(cx,x=>{ ell(g,x,baseY-r,r,r,P.glassSh); ell(g,x,baseY-r,r-1,r-1,mix(glow,P.glassSh,0.35));
      ell(g,x-r*0.4,baseY-r*1.3,r*0.4,r*0.4,P.glassHi); R(g,x-1,baseY-2*r,2,r,P.glassSh); R(g,x-2,baseY-2*r-1,4,1,P.brass); });
    VATS.push({x:cx,y:Math.round(baseY-r-1),r:Math.round(r*0.7),glow,gdk:mix(glow,'#000',0.4),round:true});
  }
  function tube(x1,y1,x2,y2){ const n=Math.abs(x2-x1)+Math.abs(y2-y1); for(let i=0;i<=n;i++){ const t=i/n; const x=x1+(x2-x1)*t,y=y1+(y2-y1)*t-Math.sin(t*Math.PI)*4;
    wrap(x,ox=>{R(g,ox|0,y|0,1,2,P.glassSh);R(g,ox|0,y|0,1,1,P.glassHi);}); } }

  cauldron(60,FH-6,13,P.potG,P.potGdk); flask(86,FH-6,6,P.potM); tube(60,FH-20,86,FH-14);
  wrap(46,x=>{ringEll(g,x,FH-20,3,3,P.brassSh);ell(g,x,FH-20,2,2,P.brassHi);R(g,x,FH-21,1,2,P.stoneSh);R(g,x,FH-20,1,1,P.bloodHi);});  // gauge
  cauldron(176,FH-6,11,P.potM,P.potMdk); flask(150,FH-6,5,P.potG); tube(150,FH-16,176,FH-18);
  // beaker shelf between clusters
  wrap(116,x=>{ R(g,x-14,FH-10,28,2,P.stoneWarm); R(g,x-14,FH-8,28,1,P.stoneSh);
    [-9,-3,4,9].forEach((bx,i)=>{ const gl=[P.potG,P.potM][i&1]; R(g,x+bx-1,FH-15,3,5,P.glassSh); R(g,x+bx-1,FH-13,3,3,mix(gl,P.glassSh,0.2)); }); });
})();

/* ================= NEAR : foreground column + candelabra ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  (function(cx,w){ wrap(cx,x=>{ for(let y=CEIL;y<H;y++)for(let dx=-w;dx<=w;dx++){ const rx=dx/w;
      let c=mix(P.stoneLit,P.stone,ss(-1,0.7,rx)); c=mix(c,P.stoneSh,ss(0.3,1,rx)*0.85);
      if(Math.abs(dx)%3===0&&Math.abs(dx)<w-1)c=mix(c,P.stoneSh,0.35); R(g,x+dx,y,1,1,c);}
    R(g,x-w-3,CEIL,(w+3)*2,4,P.stoneHi); R(g,x-w-3,CEIL+4,(w+3)*2,1,P.stoneSh);
    R(g,x-w-4,CEIL+2,1,3,P.stoneSh); R(g,x+w+3,CEIL+2,1,3,P.stoneSh); }); })(12,7);          // big fluted column (left)

  (function(cx){ wrap(cx,x=>{ R(g,x-1,90,2,28,P.brassSh); R(g,x-4,118,8,2,P.brass);
    R(g,x-8,92,16,1,P.brassSh); R(g,x-8,90,1,3,P.brassSh); R(g,x+7,90,1,3,P.brassSh); R(g,x-1,86,2,5,P.brassSh);
    ell(g,x,118,5,2,P.brassSh);                                                                // foot
    [-8,0,8].forEach(dx=>{ R(g,x+dx-1,84,2,3,P.wax); CANDLES.push({x:cx+dx,y:83,sc:1.0,anchor:'near'}); }); }); })(228);
})();

/* ================= GND : marble checkerboard (perspective) + GOLD inlay/medallions + akumaru ================= */
const gndC=mk();(function(){
  const g=gndC.getContext('2d');
  const rowIdx=new Int32Array(H+1); { let rf=0; for(let y=H;y>=FH;y--){ rowIdx[y]=Math.floor(rf); const d=(y-FH)/(H-FH); rf += 0.16+0.30*(1-d); } }
  const grime=vn(16,8,77), vein=vn(32,10,5);
  const TW=16;
  for(let y=FH;y<H;y++){ const d=(y-FH)/(H-FH); const ri=rowIdx[y]; const hzf=ss(0.0,0.55,d);
    for(let x=0;x<W;x++){ const col=Math.floor(x/TW); const chk=(col+ri)&1; let c=chk?P.marbleL:P.marbleD;
      c=mix(c,P.marbleGrime,grime(x,y)*0.32);
      if(chk && vein(x*1.2+5,y)>0.72) c=mix(c,P.marbleVein,0.3);                 // veins on light tiles
      c=mix(P.haze,c,0.32+0.68*hzf);
      if(x%TW===0||rowIdx[y-1]!==ri) c=mix(c,P.grout,0.55);                       // grout
      dp(g,x,y,c,mix(c,P.marbleD,0.22),0.5);
    } }
  // ornate gold inlay border line across the floor back edge (luxury)
  for(let x=0;x<W;x++){ const seg=x%8; let gc = seg<1?P.goldHi: seg<4?P.gold: seg<5?P.goldSh: P.gold;
    R(g,x,FH+2,1,1,mix(gc,P.marbleD,0.15)); R(g,x,FH+3,1,1,P.goldSh); }
  R(g,0,FH+1,W,1,mix(P.gold,P.marbleD,0.4)); R(g,0,FH+4,W,1,P.grout);

  // inlaid gold medallions (quatrefoil) at intervals — tileable (64 spacing)
  function medallion(cx,cy,r){ wrap(cx,x=>{
    ringEll(g,x,cy,r,r*0.5,P.goldSh); ringEll(g,x,cy,r-1,r*0.5-0.5,P.gold);
    ringEll(g,x,cy,r-3,r*0.5-1.5,P.goldHi);
    [[0,-1.2],[0,1.2],[-2.2,0],[2.2,0]].forEach(d=>ell(g,x+d[0],cy+d[1],1.6,1,P.gold));   // quatrefoil
    ell(g,x,cy,1.4,0.8,P.goldHi);
  }); MEDAL.push({x:cx,y:cy,r}); }
  medallion(32,112,7); medallion(96,112,7); medallion(160,112,7); medallion(224,112,7);

  // akumaru blobs lurking on the marble (clustered, off the medallions)
  const surf=x=>FH+8+Math.round(2*TS(x,3));
  const BCL=[68,144,200];
  BCL.forEach((bx)=>{ const base=surf(bx); wrap(bx,sx=>{
    for(let dy=-7;dy<=0;dy++)for(let dx=-9;dx<=9;dx++){ if((dx*dx)/81+(dy*dy)/49<=1){ const rx=dx/9;
      let c=mix(P.blobSheen,P.blob,ss(-0.5,0.6,rx)); c=mix(c,P.blob,ss(0,1,(dy+7)/7)*0.5); dp(g,sx+dx,base-1+dy,c,P.blob,0.5);} }
    R(g,sx-7,base-1,1,3,P.blob); R(g,sx+6,base-1,1,3,P.blob);
    R(g,sx-6,base-9,1,3,P.blob); R(g,sx+5,base-9,1,3,P.blob);
    R(g,sx-3,base-5,2,2,P.blobEye); R(g,sx+2,base-5,2,2,P.blobEye);
    R(g,sx-3,base-5,1,1,P.blobEyeHot); R(g,sx+2,base-5,1,1,P.blobEyeHot);
    R(g,sx-1,base-3,2,1,mix(P.blob,'#000',0.4));
    g.globalAlpha=0.16; ell(g,sx,base+3,7,2,P.blobEye); g.globalAlpha=1;
  }); });
})();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.05,far:0.18,mid:0.42,near:0.68,gnd:1.0};
const SPEED=14;
const show={sky:1,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function moonShaft(g,t,cam){                                  // soft diagonal beam from central window
  let sx=((128 - cam*spd.far)%W+W)%W; g.globalCompositeOperation='lighter';
  wrap(sx,X=>{ for(let i=0;i<40;i++){ const y=68+i; const x=X-6 - i*0.35; const wdt=4+i*0.18;
    g.globalAlpha=0.045*ss(40,8,i); for(let k=0;k<wdt;k++)R(g,(x+k)|0,y,1,1,P.shaft); } });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function potions(g,t,cam){
  g.globalCompositeOperation='lighter';
  for(const v of VATS){ let sx=((v.x-cam*spd.mid)%W+W)%W;
    wrap(sx,X=>{ const pr=v.r;
      for(let dx=-pr;dx<=pr;dx++){ const bob=Math.sin(t*3+dx*0.6+v.x)*0.8; const surfY=v.y+Math.round(bob)-(v.round?Math.round(Math.sqrt(Math.max(0,pr*pr-dx*dx))*0.3):0);
        const lit=0.5+0.5*Math.sin(t*4+dx*0.9+v.x*0.3); g.globalAlpha=0.5; R(g,X+dx,surfY,1,2,mix(v.gdk,v.glow,0.4+0.5*lit)); }
      const br=mul((v.x*7)|0); for(let b=0;b<3;b++){ const ph=(t*1.6+b*2.1+v.x)%3; const by=v.y-ph*2.5; const bx=Math.round((br()*2-1)*pr*0.6); if(ph<2.6){g.globalAlpha=0.6*(1-ph/3);ell(g,X+bx,by,1,1,v.glow);} }
      g.globalAlpha=0.16+0.06*Math.sin(t*3+v.x); ell(g,X,v.y,pr+3,pr*0.8+3,v.glow);
    });
  }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function candles(g,t,cam){
  g.globalCompositeOperation='lighter';
  for(const c of CANDLES){ const sp=c.anchor==='near'?spd.near:c.anchor==='far'?spd.far:spd.sky; let sx=((c.x-cam*sp)%W+W)%W;
    const fl=0.7+0.3*Math.sin(t*9+c.x)+0.15*Math.sin(t*23+c.x*2); const hh=Math.round((2+c.sc*1.5)*fl);
    wrap(sx,X=>{ for(let i=0;i<hh;i++){ const w=i<hh*0.5?1:0; const col=i<hh*0.4?P.flameHot:i<hh*0.7?P.flame:P.flameLow; g.globalAlpha=0.9; R(g,X-w,c.y-i,1+w*2,1,col);} g.globalAlpha=0.1*fl; ell(g,X,c.y-1,3,3,P.candleGlow); });
  }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function goldShimmer(g,t,cam){                                // gentle sweep over the gold medallions
  g.globalCompositeOperation='lighter';
  for(const m of MEDAL){ let sx=((m.x-cam*spd.gnd)%W+W)%W; const sh=0.5+0.5*Math.sin(t*1.4+m.x*0.1);
    wrap(sx,X=>{ g.globalAlpha=0.10+0.14*sh; ell(g,X,m.y,m.r,m.r*0.5,P.goldHi); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
const MOT=[]; { const r=mul(99); for(let i=0;i<14;i++) MOT.push({x:r()*W,y:54+r()*54,ph:r()*6.28,sp:5+r()*7,dr:0.2+r()*0.6,sz:r()<0.4?2:1}); }
function motes(g,t,cam){
  for(const m of MOT){ const yy=m.y-((t*m.sp+m.ph*9)%56); const ay=((yy%H)+H)%H; const xx=((m.x-cam*spd.mid+Math.sin(t*m.dr+m.ph)*4)%W+W)%W;
    if(ay<CEIL+2)continue; g.globalAlpha=Math.max(0,0.3+0.4*Math.sin(t*2.2+m.ph)); R(g,xx|0,ay|0,m.sz,m.sz,P.mote); }
  g.globalAlpha=1;
}

let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  moonShaft(mg,t,cam);
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  potions(mg,t,cam); motes(mg,t,cam);
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  candles(mg,t,cam);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
  goldShimmer(mg,t,cam);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
