window.__MAP_desert = function(document, window, requestAnimationFrame){
const W=256,H=128,HOR=70;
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
function ring(g,cx,cy,r,c){for(let a=0;a<56;a++){const an=a/56*6.283;R(g,Math.round(cx+Math.cos(an)*r),Math.round(cy+Math.sin(an)*r),1,1,c);}}
const ss=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function mul(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,fn)=>{x=((x%W)+W)%W;fn(x-W);fn(x);fn(x+W);};
const TS=(x,k,p)=>Math.sin(x*(Math.PI*2*k/W)+(p||0));
function vn(cpx,cpy,seed){const nx=Math.round(W/cpx);const sm=t=>t*t*(3-2*t);
  const hash=(i,j)=>{i=((i%nx)+nx)%nx;let n=(Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(seed,2246822519))>>>0; n=Math.imul(n^(n>>>13),1274126177)>>>0;return ((n^(n>>>16))>>>0)/4294967296;};
  return (x,y)=>{const fx=x/cpx,fy=y/cpy,ix=Math.floor(fx),iy=Math.floor(fy),tx=sm(fx-ix),ty=sm(fy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1); return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;};}
const depth=y=>Math.pow(ss(HOR,H,y),0.85);

/* ---------- palette (warm late-afternoon desert) ---------- */
const P={
  skyTop:'#9fb0d4', skyMid:'#e8c4a0', skyHi:'#f6d8a4', skyLow:'#fbe2b0',
  sun:'#fdeab4', sunHot:'#fff6dc', sunGlow:'#f8c878', cloud:'#f6e6cc', cloudSh:'#e2c0a0',
  mesaFar:'#c8a2a4', mesaMid:'#b98c78', mesa:'#a87a58', mesaSh:'#855840', mesaHi:'#d2aa82', strata:'#956848',
  sandHi:'#f6dca6', sand:'#e9c98e', sandMid:'#d6b276', sandSh:'#b88a58', sandDeep:'#946a42', sandSpark:'#fff0c4',
  rock:'#b58a66', rockHi:'#d8ae84', rockSh:'#7c5a40', rockDeep:'#583e2c',
  cactus:'#6a9a58', cactusHi:'#8cbe76', cactusSh:'#487440', cactusDeep:'#345a2e', spine:'#caca8a', flower:'#f4a0c0',
  shrub:'#9a8a50', shrubHi:'#bcae6c', shrubSh:'#6e6038',
  palm:'#5a8a48', palmHi:'#80b066', trunk:'#8a6a46', water:'#86ccd2', waterHi:'#b8ecec',
  haze:'#f8e8c8', shadow:'#8a6038', tumble:'#a89060', tumbleSh:'#7a6444', bone:'#ece4d2', boneSh:'#c0b29a'
};

/* ================= SKY : warm gradient + sun + clouds (toggleable) ================= */
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  for(let y=0;y<H;y++){ let c=mix(P.skyTop,P.skyMid,ss(40,HOR-6,y)); c=mix(c,P.skyHi,ss(HOR-14,HOR,y)); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.skyLow,0.25),0.5); }
  // sun (warm, mid-high) with layered glow
  const sx=188,sy=58;
  for(let r=20;r>=0;r--){ g.globalAlpha=0.10; ell(g,sx,sy,r,r,mix(P.skyHi,P.sunGlow,ss(20,4,r))); } g.globalAlpha=1;
  ell(g,sx,sy,7,7,P.sun); ell(g,sx,sy,5,5,P.sunHot); ell(g,sx-1,sy-1,2,2,'#ffffff');
  // wispy clouds (warm)
  const cl=[[60,44,9],[110,40,7],[228,46,6],[150,50,8]];
  for(const[cx,cy,cw] of cl){ wrap(cx,x=>{ for(let i=-cw;i<=cw;i++){ const h=Math.round(2*Math.cos(i/cw*1.5)); ell(g,x+i,cy- (i>0?h:Math.round(h*0.6)),1.6,1,mix(P.cloud,P.cloudSh,ss(-cw,cw,i)*0.5)); } R(g,x-cw,cy+1,cw*2,1,P.cloudSh); }); }
})();

/* ================= FAR : layered mesas + far dune ridge + distant cacti + pyramid (persists when sky off) ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  // hazy distant mesas / plateaus (flat-topped), layered back-to-front
  function butte(cx,baseY,topY,w,col,hz){ const T=c=>mix(c,P.haze,hz); wrap(cx,x=>{
    for(let yy=topY;yy<=baseY;yy++){ const t=(yy-topY)/Math.max(1,baseY-topY); for(let dx=-w;dx<=w;dx++){ const rx=dx/w;
      let c=mix(T(col),T(P.mesaSh),ss(0.2,1,Math.abs(rx))*0.7); if((yy%5===0)) c=mix(c,T(P.strata),0.3); R(g,x+dx,yy,1,1,c);} }
    R(g,x-w,topY,w*2,1,T(P.mesaHi)); R(g,x-w-1,baseY-2,1,3,T(P.mesaSh)); R(g,x+w,baseY-2,1,3,T(P.mesaSh)); }); }
  butte(40,HOR-1,HOR-12,18,P.mesaFar,0.55); butte(150,HOR,HOR-15,22,P.mesaFar,0.62); butte(232,HOR-1,HOR-9,14,P.mesaFar,0.5);
  butte(95,HOR,HOR-8,16,P.mesaMid,0.4); butte(205,HOR,HOR-11,20,P.mesaMid,0.45);
  // distant pyramid silhouette
  wrap(120,x=>{ for(let i=0;i<10;i++){ const wseg=10-i; R(g,x-wseg,HOR-1-i,wseg*2,1, mix(mix(P.mesa,P.haze,0.5),P.mesaSh,i/10)); } R(g,x,HOR-11,1,1,mix(P.mesaHi,P.haze,0.4)); });
  // far dune ridge
  for(let x=0;x<W;x++){ const ry=HOR + Math.round(1.4*TS(x,3)+1.0*TS(x,7,1.1)); for(let yy=ry;yy<=HOR+2;yy++) R(g,x,yy,1,1,mix(P.sandMid,P.haze,0.3)); R(g,x,ry,1,1,mix(P.sandHi,P.haze,0.3)); }
  // tiny distant cacti silhouettes on the ridge
  const dr=mul(91); for(let i=0;i<7;i++){ const cx=Math.round(dr()*W); wrap(cx,x=>{ const cy=HOR-1; R(g,x,cy-4,1,4,mix(P.cactusSh,P.haze,0.45)); R(g,x-1,cy-3,1,1,mix(P.cactusSh,P.haze,0.45)); R(g,x+1,cy-2,1,1,mix(P.cactusSh,P.haze,0.45)); }); }
})();

/* ================= MID : rock arch + saguaro cacti + butte ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function saguaro(cx,baseY,h,arms){ wrap(cx,x=>{
    for(let yy=baseY-h;yy<=baseY;yy++){ for(let dx=-2;dx<=2;dx++){ const rx=dx/2; let c=mix(P.cactus,P.cactusHi,ss(0.5,-1,rx)); c=mix(c,P.cactusSh,ss(0.3,1,rx)*0.9); if(((yy)%3===0)&&Math.abs(dx)<2)c=mix(c,P.cactusSh,0.25); R(g,x+dx,yy,1,1,c);} }
    R(g,x,baseY-h,1,1,P.cactusHi); R(g,x-2,baseY-h+2,1,2,P.cactusDeep);
    for(const[side,ay,ah] of arms){ const ax=x+side*3; const elbow=baseY-ay;
      for(let dx=0;dx<=2;dx++)R(g,x+side*(2+dx),elbow,1,1,P.cactus);                                      // out
      for(let yy=elbow-ah;yy<=elbow;yy++)for(let dx=-1;dx<=1;dx++){ const rx=dx/1.2; let c=mix(P.cactus,P.cactusHi,ss(0.5,-1,rx*side)); c=mix(c,P.cactusSh,ss(0.3,1,rx*side)*0.8); R(g,ax+side+dx,yy,1,1,c);} R(g,ax+side,elbow-ah,1,1,P.cactusHi); }
    for(let yy=baseY-h+1;yy<baseY;yy+=2){ R(g,x-3,yy,1,1,P.spine); R(g,x+3,yy,1,1,P.spine);} }); }
  // natural rock arch (two legs + curved span)
  (function arch(cx){ wrap(cx,x=>{ const base=HOR+2, springY=HOR-12, apexY=HOR-18, span=11;
    for(const lx of [-span,span]){ for(let yy=springY;yy<=base;yy++)for(let dx=-3;dx<=3;dx++){ const rx=dx/3; let c=mix(P.rock,P.rockHi,ss(0.4,-1,rx)); c=mix(c,P.rockSh,ss(0.2,1,rx)*0.9); if((yy%4===0))c=mix(c,P.rockSh,0.25); R(g,x+lx+dx,yy,1,1,c);} }
    for(let a=0;a<=64;a++){ const an=Math.PI*(a/64); const ax=Math.round(x-Math.cos(an)*span), ay=Math.round(springY-Math.sin(an)*(springY-apexY)); for(let tk=0;tk<3;tk++){ let c=mix(P.rock,P.rockHi,0.3-tk*0.2); R(g,ax,ay+tk,1,1,c);} R(g,ax,ay-1,1,1,P.rockHi); }
    g.globalAlpha=0.25; ell(g,x,base+1,span+4,2,P.rockDeep); g.globalAlpha=1; }); })(68);
  saguaro(150,HOR+2,20,[[1,12,6],[-1,8,4]]); saguaro(120,HOR+2,13,[[-1,7,4]]);
  saguaro(232,HOR+2,17,[[1,10,5],[-1,6,3]]);
  // a mid butte (closer, warmer)
  (function(cx){ wrap(cx,x=>{ const base=HOR+2, top=HOR-10, w=15; for(let yy=top;yy<=base;yy++){ const t=(yy-top)/(base-top); for(let dx=-w;dx<=w;dx++){ const rx=dx/w; let c=mix(P.mesa,P.mesaHi,ss(0.3,-1,rx)); c=mix(c,P.mesaSh,ss(0.2,1,rx)*0.8); if(yy%5===0)c=mix(c,P.strata,0.35); R(g,x+dx,yy,1,1,c);} } R(g,x-w,top,w*2,1,P.mesaHi); }); })(20);
})();

/* ================= NEAR : big saguaro + rocks + barrel cactus + shrubs + cow skull ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  const surf=x=>HOR+6+Math.round(8*depth(HOR+18)) ; // approx near surface (refined per-x in gnd); use a fixed near baseline
  function bigSaguaro(cx,baseY,h){ wrap(cx,x=>{
    for(let yy=baseY-h;yy<=baseY;yy++){ for(let dx=-3;dx<=3;dx++){ const rx=dx/3; let c=mix(P.cactus,P.cactusHi,ss(0.5,-1,rx)); c=mix(c,P.cactusSh,ss(0.3,1,rx)*0.9); c=mix(c,P.cactusDeep,ss(0.7,1,rx)*0.5); if(yy%3===0&&Math.abs(dx)<3)c=mix(c,P.cactusSh,0.22); R(g,x+dx,yy,1,1,c);} }
    R(g,x-1,baseY-h,3,1,P.cactusHi);
    for(const[side,ay,ah] of [[1,16,9],[-1,11,6]]){ const elbow=baseY-ay; for(let dx=0;dx<=3;dx++)R(g,x+side*(3+dx),elbow,1,2,P.cactus);
      for(let yy=elbow-ah;yy<=elbow;yy++)for(let dx=-1;dx<=1;dx++){ let c=mix(P.cactus,P.cactusHi,ss(0.5,-1,dx/1.2*side)); c=mix(c,P.cactusSh,ss(0.3,1,dx/1.2*side)*0.8); R(g,x+side*5+dx,yy,1,1,c);} R(g,x+side*5,elbow-ah,1,1,P.cactusHi); ell(g,x+side*5,elbow-ah-1,1,1,P.flower); }
    for(let yy=baseY-h+2;yy<baseY;yy+=2){ R(g,x-4,yy,1,1,P.spine); R(g,x+4,yy,1,1,P.spine);} 
    g.globalAlpha=0.28; ell(g,x+5,baseY+1,8,2,P.shadow); g.globalAlpha=1; }); }
  bigSaguaro(214,H-6,30);
  // rock cluster (foreground)
  function rocks(cx,baseY){ wrap(cx,x=>{ const sizes=[[0,0,7,5],[-8,1,5,4],[7,2,4,3]]; for(const[ox,oy,rw,rh] of sizes){ for(let dy=-rh;dy<=rh;dy++)for(let dx=-rw;dx<=rw;dx++){ if((dx*dx)/(rw*rw)+(dy*dy)/(rh*rh)>1)continue; let c=mix(P.rock,P.rockHi,ss(0.4,-1,(dx+dy)/(rw+rh))); c=mix(c,P.rockSh,ss(0.3,1,(dx+dy)/(rw+rh))*0.9); if(dy<-rh*0.3)c=mix(c,P.rockHi,0.3); R(g,x+ox+dx,baseY+oy-dy- rh,1,1,c);} } g.globalAlpha=0.28; ell(g,x,baseY+1,11,2,P.shadow); g.globalAlpha=1; }); }
  rocks(40,H-4);
  // barrel cactus
  wrap(96,x=>{ const by=H-6; for(let dy=-7;dy<=0;dy++)for(let dx=-5;dx<=5;dx++){ if((dx*dx)/25+(dy*dy)/49>1)continue; let c=mix(P.cactus,P.cactusHi,ss(0.5,-1,dx/5)); c=mix(c,P.cactusSh,ss(0.3,1,dx/5)*0.9); R(g,x+dx,by+dy,1,1,c);} for(let i=-4;i<=4;i+=2)R(g,x+i,by-7,1,2,P.cactusDeep); for(let i=-3;i<=3;i+=3){R(g,x+i,by-7,1,1,P.flower);} g.globalAlpha=0.28; ell(g,x,by+1,6,2,P.shadow); g.globalAlpha=1; });
  // desert shrubs
  function shrub(cx,baseY){ wrap(cx,x=>{ for(let i=0;i<7;i++){ const a=-1.3+i*0.43; R(g,x+Math.round(Math.cos(a)*4),baseY-Math.round(2+Math.abs(Math.sin(a))*5),1,4,mix(P.shrub,P.shrubHi,i/7));} R(g,x-1,baseY-1,3,1,P.shrubSh); }); }
  shrub(140,H-3); shrub(178,H-2);
  // cow skull (desert detail)
  wrap(64,x=>{ const by=H-4; ell(g,x,by-3,4,3,P.bone); R(g,x-1,by-1,3,3,P.bone); R(g,x-4,by-4,2,2,P.bone); R(g,x+3,by-4,2,2,P.bone); R(g,x-5,by-5,2,2,P.boneSh); R(g,x+4,by-5,2,2,P.boneSh); R(g,x-2,by-3,1,1,P.rockDeep); R(g,x+2,by-3,1,1,P.rockDeep); R(g,x,by,1,2,P.boneSh); g.globalAlpha=0.25; ell(g,x,by+2,6,1,P.shadow); g.globalAlpha=1; });
})();

/* ================= GND : golden sand dunes (heightfield + wind ripples) + pebbles + tracks + snake + shadows ================= */
const gndC=mk();(function(){
  const g=gndC.getContext('2d'); const BOT=H;
  const Ymap=new Float32Array(BOT+2); { let acc=0; for(let y=0;y<=BOT+1;y++){ const d=depth(Math.max(HOR+1,y)); Ymap[y]=acc; acc+=0.5+(1-d)*1.9; } }
  function YY(y){ y=Math.max(0,Math.min(BOT,y)); const i=y|0,f=y-i; return Ymap[i]+(Ymap[i+1]-Ymap[i])*f; }
  const n1=vn(32,10,401), n2=vn(16,8,77), n3=vn(64,6,150);
  function hf(x,y){ const Y=YY(y), d=depth(y);
    return n1(x,Y*0.7)*1.0 + n2(x,Y*1.2+5)*0.45*(0.5+0.5*d) + n3(x,Y*2.2+9)*0.18*Math.max(0,d-0.05) + 0.12*Math.sin(Y*0.22 + n1(x,1.0)*6)*(0.3+0.7*d);
  }
  const crestY=new Array(W); for(let x=0;x<W;x++) crestY[x]=HOR+Math.round(1.4*TS(x,3)+1.0*TS(x,7,1.1));
  for(let y=HOR;y<BOT;y++){ const d=depth(y), hz=ss(HOR+18,HOR,y), con=0.55+d*1.0;
    let base=mix(mix(P.sandMid,P.sand,d),P.haze,hz*0.4);
    for(let x=0;x<W;x++){ if(y<crestY[x])continue;
      const h0=hf(x,y);
      const e=0.9, gx=hf(x+e,y)-hf(x-e,y), gy=hf(x,y+e)-hf(x,y-e); let light=-(gx*0.8+gy*1.2)*con;
      // wind ripples: fine bands following depth
      const rip=Math.sin((YY(y)*0.9) + x*(Math.PI*2*4/W) + n1(x,2.0)*1.5); light += 0.16*rip*con;
      let c= light>0.5?mix(base,P.sandHi,0.6): light>0.16?mix(base,P.sandHi,0.32): light>-0.16?base: light>-0.5?mix(base,P.sandSh,0.5):mix(base,P.sandDeep,0.55);
      dp(g,x,y,c,mix(c,base,0.3),0.5);
      if(light>0.62 && bay(x,y)<0.25) R(g,x,y,1,1,P.sandSpark);
    } }
  const surf=x=>crestY[((x%W)+W)%W]+Math.round((H-crestY[((x%W)+W)%W])*0.55);
  // scattered pebbles + small rocks
  const pr=mul(303); for(let i=0;i<26;i++){ const cx=Math.round(pr()*W), by=surf(cx)+Math.round(pr()*10), s=1+(pr()*2|0); wrap(cx,x=>{ ell(g,x,by,s,Math.max(1,s-1),mix(P.rock,P.sandSh,0.4)); R(g,x-1,by-1,1,1,mix(P.rockHi,P.sandHi,0.3)); g.globalAlpha=0.2; ell(g,x+1,by+1,s+1,1,P.shadow); g.globalAlpha=1; }); }
  // little shrubs dotting the sand
  const sr=mul(412); for(let i=0;i<10;i++){ const cx=Math.round(sr()*W), by=surf(cx)+Math.round(sr()*8); wrap(cx,x=>{ for(let k=0;k<5;k++){ const a=-1.2+k*0.6; R(g,x+Math.round(Math.cos(a)*2),by-Math.round(1+Math.abs(Math.sin(a))*3),1,3,mix(P.shrub,P.shrubHi,k/5)); } }); }
  // footprint trail receding
  const tr=mul(55); let txx=30, tyy=H-6; for(let i=0;i<14;i++){ const cx=txx, by=tyy; wrap(cx,x=>{ R(g,x,by,1,1,mix(P.sandSh,P.sandDeep,0.4)); R(g,x+1,by,1,1,mix(P.sandSh,P.sandDeep,0.3)); }); txx+=8; tyy-=2; }
  // a sand snake (subtle S-curve)
  wrap(170,x=>{ const by=H-9; for(let s=0;s<16;s++){ const yy=by+Math.round(Math.sin(s*0.5)*2); R(g,x+s,yy,1,1,mix(P.sandSh,P.rockSh,0.4)); if(s%4===0)R(g,x+s,yy,1,1,mix(P.sandHi,P.rock,0.3)); } R(g,x+15,by+Math.round(Math.sin(16*0.5)*2)-1,1,1,P.rockDeep); });
})();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.05,far:0.18,mid:0.46,near:1.0,gnd:1.0};
const SPEED=11;
const show={sky:0,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function sunGlow(g,t,cam){ let sx=((188-cam*spd.sky)%W+W)%W; const pulse=0.5+0.5*Math.sin(t*0.6); g.globalCompositeOperation='lighter';
  wrap(sx,X=>{ g.globalAlpha=0.10+0.06*pulse; ell(g,X,58,16,16,P.sunGlow); }); g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function heatHaze(g,t,cam){ // shimmer band near the horizon
  g.globalCompositeOperation='lighter';
  for(let y=HOR-2;y<HOR+8;y++){ const a=0.05*(1-Math.abs(y-(HOR+3))/6); for(let x=0;x<W;x++){ const w=Math.sin(x*0.18 + t*5 + y*0.5); if(w>0.5){ g.globalAlpha=a*(w-0.5)*2; R(g,x,y,1,1,P.haze);} } }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
const SAND=[]; { const r=mul(88); for(let i=0;i<40;i++) SAND.push({x:r()*W,y:HOR+r()*(H-HOR),sp:14+r()*22,sw:0.5+r()*1,ph:r()*6.28}); }
function blowSand(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const s of SAND){ const x=((s.x - t*s.sp - cam*spd.gnd)%W+W)%W; const y=s.y+Math.round(Math.sin(t*s.sw+s.ph)*2); if(y<HOR)continue; g.globalAlpha=0.18+0.12*Math.sin(t*2+s.ph); R(g,x|0,y|0,1,1, bay(x|0,y|0)<0.5?P.sandHi:P.sandSpark); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function tumbleweed(g,t,cam){ // rolls across the foreground, bouncing
  const period=9.0, ph=(t%period)/period; const x=((1-ph)*(W+40)-20 - cam*spd.near*0); // travels right->left in screen space
  const groundY=H-7 - Math.abs(Math.round(4*Math.sin(t*5)));   // bounce
  const rot=t*7; wrap(x,X=>{ ell(g,X,groundY,5,5,P.tumbleSh); 
    for(let a=0;a<8;a++){ const an=a/8*6.283+rot; R(g,Math.round(X+Math.cos(an)*4),Math.round(groundY+Math.sin(an)*4),1,1,P.tumble); R(g,Math.round(X+Math.cos(an+1)*2),Math.round(groundY+Math.sin(an+1)*2),1,1,P.tumble);} 
    ell(g,X,groundY,2,2,mix(P.tumble,P.tumbleSh,0.5)); g.globalAlpha=0.2; ell(g,X,H-5,5,1,P.shadow); g.globalAlpha=1; }); }
function vulture(g,t,cam){ // a bird circling high
  const cx=80+Math.round(40*Math.sin(t*0.3)), cy=44+Math.round(4*Math.cos(t*0.3)); const flap=Math.sin(t*4);
  let sx=((cx-cam*spd.far)%W+W)%W; wrap(sx,X=>{ R(g,X,cy,1,1,P.rockDeep); R(g,X-2,cy-(flap>0?1:0),2,1,P.rockDeep); R(g,X+1,cy-(flap>0?1:0),2,1,P.rockDeep); }); }

let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.sky)sunGlow(mg,t,cam);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  if(show.far)vulture(mg,t,cam);
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
  heatHaze(mg,t,cam);
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  blowSand(mg,t,cam); tumbleweed(mg,t,cam);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
