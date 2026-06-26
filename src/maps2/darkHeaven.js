window.__MAP_darkHeaven = function(document, window, requestAnimationFrame){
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

/* ---------- palette (near-monochrome dark + crimson corruption) ---------- */
const P={
  voidTop:'#080610', voidMid:'#13101e', voidLow:'#201b2c', horizon:'#322b3a',
  eclipse:'#06040a', corona:'#5e1822', coronaHot:'#9a2630', coronaGlow:'#3a121c',
  star:'#46414e', starDead:'#6a2630',
  corrA:'#5a1e2e', corrB:'#3a2440', corrGlow:'#8a283a',
  peak:'#262230', peakSh:'#15121c', peakHi:'#39354a', peakRim:'#5e2030',
  iceHi:'#4a4658', ice:'#322e3e', iceMid:'#262230', iceSh:'#16131c', iceDeep:'#0d0b12', iceCore:'#7a2438', iceCoreHot:'#c23a4c',
  snowHi:'#403b48', snow:'#2e2a36', snowMid:'#242029', snowSh:'#16131c', snowDeep:'#0c0a10', snowSpark:'#5a5462',
  patchIce:'#2a2632', patchHi:'#3c3848', patchSh:'#14111a',
  corrupt:'#9a2436', corruptHot:'#d8425a', corruptCool:'#5a1624', corruptDeep:'#2c0c14',
  eye:'#ff3a30', eyeHot:'#ff9a72', haze:'#28222f', ash:'#3a3340',
  holdGold:'#8a7438', holdGoldHi:'#c2aa5c', holdGoldDim:'#54462a', divine:'#b6a06a'
};

/* layout */
const AUR=[{y:58,k:2,amp:3,h:6,col:P.corrA,ph:0.0},{y:62,k:3,amp:3,h:5,col:P.corrB,ph:1.5},{y:55,k:2,amp:4,h:5,col:P.corrA,ph:3.0}];
const VEINS=[], EYES=[];

/* ================= SKY : void (droppable) ================= */
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  for(let y=0;y<H;y++){ let c=mix(P.voidTop,P.horizon,ss(0,H,y)); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.voidMid,0.3),0.5); }
  const rs=mul(31); for(let i=0;i<26;i++){ const x=rs()*W,y=rs()*46; if(rs()<0.6) R(g,x,y,1,1, rs()<0.85?mix(P.star,P.voidMid,0.4):P.starDead); }
})();

/* ================= FAR : eclipse + corruption aurora base behind peaks + blackened peaks (persist when sky removed) ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  // eclipse (black sun + thin crimson corona) — the ominous focal point, low so it sits in band
  const ex=104,ey=59;
  for(let r=16;r>=0;r--){ g.globalAlpha=0.4; ell(g,ex,ey,r,r,mix(P.voidLow,P.coronaGlow,ss(16,6,r)*0.8)); } g.globalAlpha=1;
  ell(g,ex,ey,7,7,P.eclipse);
  g.globalAlpha=0.08; ell(g,ex,ey,13,13,P.divine); g.globalAlpha=1;                                   // faded holy halo remnant
  for(let a=0;a<40;a++){ const an=a/40*6.283; if(a%3===0) R(g,Math.round(ex+Math.cos(an)*10),Math.round(ey+Math.sin(an)*10),1,1, mix(P.holdGoldDim,P.corona,0.4)); }  // broken gold corona remnant
  for(let a=0;a<48;a++){ const an=a/48*6.283; R(g,Math.round(ex+Math.cos(an)*7.5),Math.round(ey+Math.sin(an)*7.5),1,1, mix(P.corona,P.coronaHot,0.5+0.5*Math.sin(an*5))); }  // corona ring
  // blackened peaks (crimson rim)
  function peaks(baseY,cones,hzT,rim){ const T=c=>mix(c,P.haze,hzT);
    for(let x=0;x<W;x++){ let h=2+1.5*TS(x,3,0.4);
      for(const c of cones){ let best=0; for(const o of[-W,0,W]){ const dx=x-(c[0]+o); const hw=c[2]; if(Math.abs(dx)<hw){ best=Math.max(best, c[1]*(1-Math.abs(dx)/hw)); } } h=Math.max(h,best); }
      const ty=baseY-Math.round(h);
      for(let y=ty;y<=baseY+2;y++){ const t=(y-ty)/Math.max(1,baseY+2-ty); R(g,x,y,1,1,mix(T(P.peakHi),T(P.peakSh),t)); }
      R(g,x,ty,1,1,mix(T(P.peakSh),rim,0.4)); }
  }
  peaks(HOR, [[40,18,22],[120,20,26],[210,16,20]], 0.5, P.peakRim);
  peaks(HOR+1, [[80,12,30],[170,14,28],[20,9,18]], 0.66, P.corrA);
})();

/* ================= MID : blackened ice pillars/crystals + corrupted central altar (fills vertical) ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function icePillar(cx,baseY,topY,w,glowCore){ wrap(cx,x=>{
    for(let y=topY;y<=baseY;y++)for(let dx=-w;dx<=w;dx++){ const rx=dx/w;
      let c=mix(P.iceMid,P.iceHi,ss(0.5,-1,rx)); c=mix(c,P.iceSh,ss(0.3,1,rx)*0.85); if(glowCore&&Math.abs(rx)<0.22)c=mix(c,P.iceCore,0.5);
      if(((y*2+dx*7)%11)===0) c=mix(c,P.iceHi,0.2); R(g,x+dx,y,1,1,c);}
    for(let y=topY;y<=baseY;y++)R(g,x-w,y,1,1,mix(P.iceSh,P.corrGlow,0.3));               // faint crimson rim
    for(let i=0;i<w*2;i++){const yy=topY-i; const hw=w-Math.round(i*0.6); if(hw<0)break; for(let dx=-hw;dx<=hw;dx++){const rx=dx/Math.max(1,hw); let c=mix(P.iceMid,P.iceHi,ss(0.4,-1,rx)); if(glowCore&&Math.abs(rx)<0.3)c=mix(c,P.iceCore,0.5); R(g,x+dx,yy,1,1,c);} }
    if(glowCore)R(g,x,topY-w*2,1,2,P.iceCoreHot);
  }); }
  function iceCrystal(cx,baseY,h,w){ wrap(cx,x=>{
    for(let i=0;i<h;i++){ const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.ice,P.iceHi,ss(0.3,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.8); if(Math.abs(rx)<0.25)c=mix(c,P.iceCore,0.45); R(g,x+dx,y,1,1,c);} }
    for(let i=0;i<h;i++){const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t));R(g,x-half,y,1,1,mix(P.iceSh,P.corrGlow,0.35));}
    R(g,x,baseY-h,1,1,P.iceCoreHot);
  }); }
  // corrupted central altar / monolith (the boss's domain) — imposing, crimson-veined
  (function altar(cx){ wrap(cx,x=>{ const top=54, base=HOR+1;
    for(let y=top;y<=base;y++){ const t=(y-top)/(base-top); const hw=Math.round(6+8*t);          // widening pylon
      for(let dx=-hw;dx<=hw;dx++){ const rx=dx/hw; let c=mix(P.iceMid,P.peakHi,ss(0.4,-1,rx)); c=mix(c,P.iceDeep,ss(0.3,1,rx)*0.85);
        if(((y*3+dx)%13)<1) c=mix(c,P.corrupt,0.5);                                                // crimson veins
        R(g,x+dx,y,1,1,c);} }
    // jagged crown
    R(g,x-2,top-3,1,3,P.iceMid); R(g,x+1,top-2,1,2,P.iceMid); R(g,x,top-3,1,1,P.iceCoreHot);
    for(let dx=-7;dx<=7;dx++)R(g,x+dx,top,1,1,mix(P.peakHi,P.corrupt,0.3));                         // lit top edge (crimson)
    R(g,x-7,top,1,base-top,mix(P.iceSh,P.corrGlow,0.4));                                            // crimson edge glow
  }); })(128);
  icePillar(46,HOR+2,59,4,true);
  iceCrystal(64,HOR+3,11,4); iceCrystal(56,HOR+3,7,3);
  icePillar(190,HOR+2,61,5,true);
  iceCrystal(206,HOR+3,9,4); iceCrystal(214,HOR+3,6,3);
  icePillar(236,HOR+2,59,4,false);
  // ruined heaven colonnade — broken celestial columns (fluted, tarnished-gold trim, crimson-cracked)
  function brokenCol(cx,h){ wrap(cx,x=>{ const base=HOR+1, top=base-h;
    for(let y=top+1;y<base-1;y++)for(let dx=-2;dx<=2;dx++){ const rx=dx/2; let c=mix(P.peakHi,P.iceSh,ss(-0.4,1,rx));
      if(Math.abs(dx)===1)c=mix(c,P.iceSh,0.35); if(((y*2+dx)%9)<1)c=mix(c,P.corrupt,0.32); R(g,x+dx,y,1,1,c);}
    R(g,x-3,top+1,7,2,mix(P.peakSh,P.holdGoldDim,0.5)); R(g,x-3,top+1,7,1,P.holdGold); R(g,x+2,top+1,1,1,P.holdGoldHi);   // gold capital
    R(g,x-3,base-2,7,2,mix(P.peakSh,P.holdGoldDim,0.4)); R(g,x-3,base-2,7,1,mix(P.holdGold,P.peakSh,0.3));                 // gold base
    R(g,x-2,top,1,2,P.iceMid); R(g,x+1,top-1,1,1,P.iceMid); R(g,x-1,top,1,1,P.iceCoreHot);                                // jagged break
    R(g,x-3,top+1,1,base-top,mix(P.iceSh,P.corrGlow,0.3));
  }); }
  brokenCol(86,16); brokenCol(94,11); brokenCol(170,13);
  // a broken halo ring drifting — tarnished gold, an arc shattered away, faint residual glow
  function haloRing(cx,cy,r){ wrap(cx,x=>{
    for(let a=0;a<72;a++){ const an=a/72*6.283; if(an>2.5&&an<3.7)continue; const px=Math.round(x+Math.cos(an)*r), py=Math.round(cy+Math.sin(an)*r*0.8);
      R(g,px,py,1,1, a%8<4?P.holdGold:P.holdGoldDim); if(a%14<2)R(g,px,py,1,1,P.holdGoldHi);}
    g.globalAlpha=0.12; ell(g,x,cy,Math.round(r*0.7),Math.round(r*0.5),P.divine); g.globalAlpha=1;
    R(g,Math.round(x+Math.cos(0.7)*r),Math.round(cy+Math.sin(0.7)*r*0.8),1,1,P.corrupt);
  }); }
  haloRing(238,57,7);
  // a fallen celestial statue — broken halo, one shattered wing, blackened, corruption creeping
  function fallenStatue(cx){ wrap(cx,x=>{ const base=HOR+2, T=P.peakHi, S=P.iceSh;
    R(g,x-6,base-2,12,3,mix(S,P.holdGoldDim,0.25)); R(g,x-6,base-2,12,1,mix(P.holdGold,S,0.4));                            // pedestal
    for(let dy=0;dy<13;dy++){ const w=Math.round(2+dy*0.28); for(let dx=-w;dx<=w;dx++){ const rx=dx/Math.max(1,w); let c=mix(T,S,ss(-0.4,1,rx)); if(((dy+dx)%7)<1)c=mix(c,P.corrupt,0.3); R(g,x+dx,base-2-dy,1,1,c);} }  // robe
    ell(g,x,base-16,2,2,T); R(g,x-1,base-17,1,1,S);                                                                       // cracked head
    for(let a=0;a<22;a++){ const an=a/22*6.283; if(an>2&&an<3.2)continue; R(g,Math.round(x+Math.cos(an)*4),Math.round(base-19+Math.sin(an)*1.8),1,1, a%4<2?P.holdGold:P.holdGoldDim);}  // broken halo
    for(let i=0;i<7;i++){ R(g,x-3-i,base-12+Math.round(i*0.7),1,3,mix(T,S,i/7)); } R(g,x-9,base-7,1,1,P.holdGoldDim);     // broken left wing
    R(g,x+3,base-11,1,2,S); R(g,x+4,base-10,1,1,S);                                                                       // shattered right wing stub
    R(g,x-1,base-3,1,3,P.corrupt); R(g,x,base-5,1,1,P.corruptHot);                                                        // corruption creeping
  }); }
  fallenStatue(72);
  // floating shattered-heaven fragments suspended in the air
  function shard(cx,cy,w){ wrap(cx,x=>{
    for(let dy=-w;dy<=w;dy++){ const half=Math.round(Math.sqrt(Math.max(0,w*w-dy*dy))*0.82);
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.iceMid,P.iceSh,ss(-0.6,1,(dy)/w)); if(Math.abs(rx)<0.3)c=mix(c,P.iceCore,0.3); R(g,x+dx,cy+dy,1,1,c);} }
    R(g,x-Math.round(w*0.5),cy-Math.round(w*0.4),1,1,P.corrGlow);
  }); }
  [44,118,164,224].forEach((cx)=>{ const sp=mul(cx+9); shard(cx,55+Math.round(sp()*9),2+(sp()*1.4|0)); if(sp()<0.55) shard(cx+Math.round((sp()-0.5)*18),60+Math.round(sp()*6),1+(sp()|0)); });
})();

/* ================= NEAR : big blackened ice formations (crimson core) ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  function bigCrystal(cx,baseY,h,w){ wrap(cx,x=>{
    for(let i=0;i<h;i++){ const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t*0.85));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.ice,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.8); c=mix(c,P.iceDeep,ss(0.6,1,rx)*0.5);
        if(Math.abs(rx)<0.2)c=mix(c,P.iceCore,0.55); if(((y+dx*5)%8)===0)c=mix(c,P.iceHi,0.2); R(g,x+dx,y,1,1,c);} }
    for(let i=0;i<h;i++){const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t*0.85));R(g,x-half,y,1,1,mix(P.iceSh,P.corrGlow,0.45));}
    R(g,x,baseY-h,1,2,P.iceCoreHot);
  }); }
  bigCrystal(20,H-1,30,7); bigCrystal(30,H-1,20,5); bigCrystal(12,H-1,16,4);
  bigCrystal(238,H-1,26,6); bigCrystal(248,H-1,18,4);
})();

/* ================= GND : ashen snow (relief) + crimson corruption veins + black ice + corrupted ruins + eyes ================= */
const gndC=mk();(function(){
  const g=gndC.getContext('2d'); const BOT=H;
  const Ymap=new Float32Array(BOT+2); { let acc=0; for(let y=0;y<=BOT+1;y++){ const d=depth(Math.max(HOR+1,y)); Ymap[y]=acc; acc+=0.5+(1-d)*1.8; } }
  function YY(y){ y=Math.max(0,Math.min(BOT,y)); const i=y|0,f=y-i; return Ymap[i]+(Ymap[i+1]-Ymap[i])*f; }
  const n1=vn(16,9,710), n2=vn(8,7,221), n3=vn(32,5,99);
  function hf(x,y){ const Y=YY(y), d=depth(y);
    return n1(x,Y*0.85)*1.0 + n2(x,Y*1.5+5)*0.5*(0.4+0.6*d) + n3(x,Y*2.6+9)*0.2*Math.max(0,d-0.05) + 0.16*Math.sin(Y*0.32 + n1(x,1.2)*6)*(0.3+0.7*d);
  }
  const crestY=new Array(W); for(let x=0;x<W;x++) crestY[x]=HOR+Math.round(1.4*TS(x,3)+1.0*TS(x,7,1));
  const TH=0.34;
  for(let y=HOR;y<BOT;y++){ const d=depth(y), hz=ss(HOR+20,HOR,y), con=0.5+d*1.0;
    let base=mix(mix(P.snowMid,P.snow,d),P.haze,hz*0.4);
    for(let x=0;x<W;x++){ if(y<crestY[x])continue;
      const h0=hf(x,y);
      if(h0<TH){ const k=(TH-h0)/TH; let c=mix(P.patchIce,P.patchHi,ss(0.2,1,k)*0.4); c=mix(c,P.patchSh,ss(0.65,1,k)*0.6); c=mix(c,P.haze,hz*0.4);
        R(g,x,y,1,1,c); if(hf(x,y-1)>=TH) R(g,x,y,1,1,mix(c,P.snowHi,0.4));
      } else {
        const e=0.9, gx=hf(x+e,y)-hf(x-e,y), gy=hf(x,y+e)-hf(x,y-e); let light=-(gx*0.9+gy*1.1)*con;
        if(hf(x,y-1.6)-h0>0.7) light-=0.7*con;
        let c= light>0.5?mix(base,P.snowHi,0.6): light>0.16?mix(base,P.snowHi,0.32): light>-0.16?base: light>-0.5?mix(base,P.snowSh,0.55):mix(base,P.snowDeep,0.6);
        dp(g,x,y,c,mix(c,base,0.3),0.5);
      }
    } }
  // crimson corruption cracks creeping across the ground — jagged/branching (record for live pulse)
  const vr=mul(414);
  for(let v=0; v<4; v++){ let x=Math.round(v*W/4 + vr()*22); let y=HOR+9+vr()*14; const len=26+Math.round(vr()*22);
    let slope=(vr()-0.5)*1.6, hold=0;
    for(let s=0;s<len;s++){ if(hold<=0){ slope=(vr()-0.5)*1.9; hold=2+(vr()*3|0); } hold--;
      y=Math.max(HOR+5,Math.min(H-7,y+slope)); const xx=((x+s)%W+W)%W, yy=Math.round(y);
      wrap(xx,sx=>{ R(g,sx,yy,1,1,P.corrupt); R(g,sx,yy-1,1,1,P.corruptCool); if(s%3===0)R(g,sx,yy,1,1,P.corruptHot); });
      if(s%6===3){ const blen=2+(vr()*3|0), bd=vr()<0.5?-1:1; for(let b=1;b<=blen;b++){ const byy=Math.min(H-6,Math.max(HOR+4,yy+b*bd)); wrap(((xx+b)%W),sx=>{R(g,sx,byy,1,1,P.corruptCool);}); } }
      VEINS.push({x:xx,y:yy}); }
  }
  // corrupted ruins (shattered black ice) sitting in the snow
  const surf=x=>crestY[((x%W)+W)%W]+Math.round((H-crestY[((x%W)+W)%W])*0.5);
  // corruption spikes erupting from the ground (clustered near the cracks)
  function corruptSpike(cx,baseY,h,w){ wrap(cx,x=>{
    for(let i=0;i<h;i++){ const y=baseY-i,t=i/h,half=Math.max(0.5,w*(1-t));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half);
        let c=mix(P.iceDeep,P.corruptDeep,0.5); c=mix(c,P.corrupt,t*0.55); if(Math.abs(rx)<0.35)c=mix(c,P.corrupt,t*0.4);
        R(g,x+dx,y,1,1,c);} }
    R(g,x,baseY-h,1,1,P.corruptHot); R(g,x-w,baseY-1,1,1,P.corrGlow);
  }); }
  [58,150,212].forEach((cx)=>{ const sp=mul(cx*3+1); const n=3+(sp()*2|0);
    for(let k=0;k<n;k++){ const sx=cx+Math.round((sp()-0.5)*18); corruptSpike(sx, surf(sx)+2, 4+(sp()*4|0), 1+(sp()*1.4|0)); } });
  function ruinBlock(cx){ const base=surf(cx); const h=14; wrap(cx,x=>{
    for(let dy=0;dy<h;dy++){ for(let dx=-4;dx<=4;dx++){ const rx=dx/4; let c=mix(P.iceMid,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.3,1,rx)*0.8); if(((dy+dx*5)%7)===0)c=mix(c,P.corrupt,0.4); R(g,x+dx,base-dy,1,1,c);} }
    R(g,x-3,base-h,2,1,P.iceMid); R(g,x+1,base-h+1,2,1,P.iceMid); R(g,x-1,base-h-1,1,1,P.iceCoreHot);
    R(g,x-4,base-Math.round(h*0.5),1,1,P.corrGlow);
    for(let i=0;i<7;i++){ R(g,x+5+Math.round(i*0.4),base-i,2,1,mix(P.iceMid,P.iceSh,i/7)); }
    g.globalAlpha=0.3; ell(g,x,base+1,8,2,P.snowDeep); g.globalAlpha=1;
  }); }
  function iceBlock(cx,w,h){ const base=surf(cx); wrap(cx,x=>{
    const hwf=t=> w*(0.22+0.78*Math.sqrt(Math.max(0,t)));
    for(let dy=0;dy<h;dy++){ const t=dy/h; const half=Math.round(hwf(t));
      for(let dx=-half;dx<=half;dx++){ const rx=dx/Math.max(1,half); let c=mix(P.ice,P.iceHi,ss(0.4,-1,rx)); c=mix(c,P.iceSh,ss(0.2,1,rx)*0.8); c=mix(c,P.iceDeep,ss(0.7,1,rx)*0.5);
        if(Math.abs(rx)<0.28)c=mix(c,P.iceCore,0.4); R(g,x+dx,base-h+dy,1,1,c);} }
    for(let dy=0;dy<h;dy++){ const half=Math.round(hwf(dy/h)); R(g,x-half,base-h+dy,1,1,mix(P.iceSh,P.corrGlow,0.4)); }
    g.globalAlpha=0.3; ell(g,x,base+1,Math.round(hwf(1)),2,P.snowDeep); g.globalAlpha=1;
  }); }
  iceBlock(74,8,9); ruinBlock(150); iceBlock(206,9,10); iceBlock(216,5,5);

  // crimson eyes peering from the dark (record for live glint)
  const er=mul(606); const eyeSpots=[40,96,128,182,224];
  eyeSpots.forEach((ex,ei)=>{ const ey=HOR+6+Math.round(er()*10); EYES.push({x:ex,y:ey,ph:er()*6.28});
    wrap(ex,sx=>{ R(g,sx-2,ey,1,1,mix(P.eye,P.snowDeep,0.4)); R(g,sx+1,ey,1,1,mix(P.eye,P.snowDeep,0.4)); }); });
})();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.05,far:0.16,mid:0.42,near:0.66,gnd:1.0};
const SPEED=13;
const show={sky:0,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function corruptAurora(g,t,cam){                   // dark sickly corruption ribbons (far-anchored)
  g.globalCompositeOperation='lighter';
  for(let bi=0;bi<AUR.length;bi++){ const a=AUR[bi];
    for(let x=0;x<W;x++){ const wx=x+cam*spd.far;
      const ray=Math.pow(0.5+0.5*Math.sin(wx*0.22+t*0.4+bi*2),2);
      const cy=a.y + a.amp*Math.sin((x/W)*a.k*6.283 + a.ph + t*0.22);
      for(let dy=-a.h;dy<=a.h;dy++){ const v=1-Math.abs(dy)/a.h; const al=0.13*v*v*(0.2+0.8*ray);
        if(al>0.01){ g.globalAlpha=al; R(g,x,(cy+dy)|0,1,1,a.col);} } }
  }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function eclipsePulse(g,t,cam){                    // breathing crimson corona (far-anchored)
  let sx=((104-cam*spd.far)%W+W)%W; const pulse=0.5+0.5*Math.sin(t*1.1);
  g.globalCompositeOperation='lighter';
  wrap(sx,X=>{ g.globalAlpha=0.10+0.14*pulse; ell(g,X,59,11,11,P.coronaGlow); });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function veinPulse(g,t,cam){                        // corruption veins breathe (gnd-anchored)
  g.globalCompositeOperation='lighter'; const pulse=0.5+0.5*Math.sin(t*1.6);
  for(let i=0;i<VEINS.length;i+=2){ const c=VEINS[i]; let sx=((c.x-cam*spd.gnd)%W+W)%W;
    wrap(sx,X=>{ g.globalAlpha=0.10+0.2*pulse; R(g,X|0,c.y,1,1,P.corruptHot); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
function eyeGlint(g,t,cam){                          // crimson eyes flicker (gnd-anchored)
  g.globalCompositeOperation='lighter';
  for(const e of EYES){ let sx=((e.x-cam*spd.gnd)%W+W)%W; const fl=Math.sin(t*2.2+e.ph);
    if(fl>0.3){ g.globalAlpha=(fl-0.3)/0.7*0.8; wrap(sx,X=>{ R(g,X-2,e.y,1,1,P.eye); R(g,X+1,e.y,1,1,P.eye); if(fl>0.85){R(g,X-2,e.y,1,1,P.eyeHot);R(g,X+1,e.y,1,1,P.eyeHot);} }); } }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1;
}
const ASH=[]; { const r=mul(202); for(let i=0;i<54;i++) ASH.push({x:r()*W,y:r()*H,sp:5+r()*10,sw:0.4+r()*1.1,ph:r()*6.28,sz:r()<0.25?2:1,dep:r()<0.5?spd.near:spd.mid}); }
function ashfall(g,t,cam){
  for(const s of ASH){ const y=((s.y + t*s.sp)%H+H)%H; const x=((s.x - cam*s.dep + Math.sin(t*s.sw+s.ph)*4)%W+W)%W;
    if(y<48)continue; g.globalAlpha=0.4+0.3*Math.sin(t*1.5+s.ph); R(g,x|0,y|0,s.sz,s.sz, s.sz>1?P.ash:P.snowSh); }
  g.globalAlpha=1;
}

const EMB=[]; { const r=mul(303); for(let i=0;i<24;i++) EMB.push({x:r()*W,y:HOR+r()*(H-HOR),sp:4+r()*7,sw:0.5+r()*1,ph:r()*6.28,sz:r()<0.3?2:1}); }
function embers(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const e of EMB){ const life=((t*e.sp+e.ph*20)%42); const y=e.y-life; if(y<48)continue; const x=((e.x-cam*spd.mid+Math.sin(t*e.sw+e.ph)*5)%W+W)%W;
    g.globalAlpha=Math.max(0,0.5*(1-life/42)); R(g,x|0,y|0,e.sz,e.sz, e.sz>1?P.corrupt:P.corruptHot); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
const WISP=[]; { const r=mul(505); for(let i=0;i<9;i++) WISP.push({x:r()*W,y:54+r()*38,sp:2.5+r()*3.5,ph:r()*6.28,sz:2+(r()*2|0)}); }
function wisps(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const w of WISP){ const x=((w.x - cam*spd.mid + t*w.sp)%W+W)%W; const y=w.y+Math.sin(t*0.8+w.ph)*3; if(y<50)continue;
    g.globalAlpha=0.10+0.10*Math.sin(t*1.3+w.ph); ell(g,x,y,w.sz,w.sz*0.7,P.corrB); R(g,x,y,1,1,mix(P.corrB,P.eye,0.3)); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function mist(g,t,cam){ g.globalCompositeOperation='lighter';
  for(let x=0;x<W;x++){ const wx=x+cam*spd.gnd*0.5; const top=HOR+1+Math.round(2*Math.sin(wx*0.05+t*0.3)); const h=7+Math.round(3*Math.sin(wx*0.08+t*0.4));
    for(let y=top;y<top+h;y++){ const v=1-(y-top)/h; g.globalAlpha=0.05*v; R(g,x,y,1,1,P.corrA);} }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function godrays(g,t,cam){ let sx=((104-cam*spd.far)%W+W)%W; g.globalCompositeOperation='lighter'; const pulse=0.5+0.5*Math.sin(t*0.3);
  wrap(sx,X=>{ for(let r=0;r<4;r++){ const sl=(-0.6+r*0.4); for(let i=2;i<26;i++){ const y=59+i,x=X+Math.round(i*sl); g.globalAlpha=0.045*(1-i/26)*pulse; R(g,x,y,1,1,P.divine);} } });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function lightning(g,t,cam){ const period=7.0, ph=t%period; if(ph>=0.16)return; const env=Math.sin((ph/0.16)*Math.PI);
  g.globalCompositeOperation='lighter'; g.globalAlpha=0.10*env; R(g,0,0,W,H,P.corrA);
  const bx=44+(Math.floor(t/period)%3)*84; g.globalAlpha=0.8*env; let yy=49;
  for(let i=0;i<22;i++){ const xx=bx+Math.round(Math.sin(i*1.6+Math.floor(t/period))*3 + (i%2?1:-1)); R(g,xx,yy+i,2,1,P.corrupt); R(g,xx,yy+i,1,1,P.corruptHot); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }

let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.far)corruptAurora(mg,t,cam);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  if(show.far)eclipsePulse(mg,t,cam);
  if(show.far)godrays(mg,t,cam);
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
  mist(mg,t,cam); veinPulse(mg,t,cam); embers(mg,t,cam); wisps(mg,t,cam); eyeGlint(mg,t,cam); ashfall(mg,t,cam); lightning(mg,t,cam);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
