window.__MAP_starryBeach = function(document, window, requestAnimationFrame){

const W=256,H=128;
const hx=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
const hs=a=>'#'+a.map(v=>Math.max(0,Math.min(255,v|0)).toString(16).padStart(2,'0')).join('');
const mix=(a,b,t)=>{const A=hx(a),B=hx(b);return hs([A[0]+(B[0]-A[0])*t,A[1]+(B[1]-A[1])*t,A[2]+(B[2]-A[2])*t]);};
const mk=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c;};
const R=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x|0,y|0,w,h);};
const BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const bay=(x,y)=>BAY[((y&3)<<2)+(x&3)]/16;
const dp=(g,x,y,a,b,f)=>{R(g,x,y,1,1, bay(x|0,y|0)<f? b:a);};
function ell(g,cx,cy,rx,ry,c){g.fillStyle=c;g.beginPath();g.ellipse(cx,cy,Math.max(0.5,rx),Math.max(0.5,ry),0,0,7);g.fill();}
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

// ---------- palette ----------
const P={
  sTop:'#39356a', sUp:'#5b4f88', sMid:'#9072aa', sHor:'#dc9fb6', sLow:'#f7ccc4',
  star:'#fdfcff', starDim:'#c9cdec', moon:'#fdf3d8', moonGlow:'#fff1d6', moonSh:'#e7d8b6',
  wFar:'#9f93bd', wMid:'#6c6fa6', wNear:'#46538c', wDeep:'#384677',
  wHi:'#cfe0f5', wMoon:'#fdf3d8', foam:'#eff4ff', shallow:'#86a0d2',
  isle:'#5b5786', isleHaze:'#9a93b6',
  rock:'#8b86a8', rockHi:'#b6b0cd', rockSh:'#5f5b80', rockDeep:'#46426480', rockCast:'#bfa98f',
  grass:'#8fc183', grassSh:'#5f9a62', grassTip:'#c2e8a6',
  drift:'#caa886', driftHi:'#e6c9a4', driftSh:'#9c7a5a',
  sandFar:'#d6c3b3', sandNear:'#ead9c4', sandHi:'#f7edda', sandSh:'#bfa68d', sandHaze:'#d9d0d4', sandWet:'#b1a28c',
  shellA:'#ffd9e4', shellB:'#fff1d8', starfish:'#ffb0c4', barn:'#e9dbe6',
  palmT:'#73604d', palmTHi:'#8c7a64', palmTSh:'#5a4a3a',
  palmF:'#5f8472', palmFhi:'#7da592', palmFsh:'#4e7163', coco:'#6e5740', cocoHi:'#86694c',
};
const HOR=74, SHORE=98, MX=182;

const skyC=mk(), farC=mk(), midC=mk(), nearC=mk(), gndC=mk();

// SKY : thin twilight + sparse stars + low moon (extra; not relied upon)
(function(){const g=skyC.getContext('2d');
  const col=ty=>{const st=[[0,P.sTop],[0.34,P.sUp],[0.62,P.sMid],[0.85,P.sHor],[1,P.sLow]];
    for(let i=0;i<st.length-1;i++){if(ty>=st[i][0]&&ty<=st[i+1][0]){const f=(ty-st[i][0])/(st[i+1][0]-st[i][0]);return mix(st[i][1],st[i+1][1],f);}}return P.sLow;};
  for(let y=0;y<H;y++){const c0=col(y/(H-1)),c1=col((y+1)/(H-1));for(let x=0;x<W;x++)dp(g,x,y,c0,c1,0.5);}
  const rng=mul(404);
  for(let i=0;i<60;i++){const x=rng()*W;const y=2+rng()*(HOR-10);
    if(Math.hypot(x-MX,y-62)<16){i--;continue;}
    const b=rng();const c=b>0.7?P.star:P.starDim;R(g,x,y,1,1,c);
    if(b>0.9){R(g,x-1,y,1,1,mix(c,P.sUp,0.4));R(g,x+1,y,1,1,mix(c,P.sUp,0.4));R(g,x,y-1,1,1,mix(c,P.sUp,0.4));R(g,x,y+1,1,1,mix(c,P.sUp,0.4));}}
  const my=62;g.globalAlpha=0.12;for(let r=15;r>4;r-=3)ell(g,MX,my,r,r,P.moonGlow);g.globalAlpha=1;
  ell(g,MX,my,5.2,5.2,P.moon);g.globalAlpha=0.5;ell(g,MX+1.6,my+0.5,4,4,P.moonSh);g.globalAlpha=1;ell(g,MX-1.2,my-1.2,1.6,1.6,'#fffdf2');
})();

// FAR : horizon glow + distant rock/islet silhouettes (fills the sea) -
function isleSil(g,bx,baseY,w,h,c){wrap(bx,x=>{for(let dx=-w;dx<=w;dx++){const t=dx/w;const hh=h*Math.sqrt(Math.max(0,1-t*t));
  for(let y=baseY-hh;y<=baseY;y++)R(g,x+dx,y,1,1,c);}});}
(function(){const g=farC.getContext('2d');
  for(let x=0;x<W;x++){for(let y=HOR-6;y<HOR+1;y++){const t=ss(HOR-6,HOR+0.5,y);g.globalAlpha=0.5*t;R(g,x,y,1,1,P.sHor);}}g.globalAlpha=1;
  // distant rock clusters at the waterline (hazy)
  isleSil(g,54,HOR+1,13,5,mix(P.isle,P.isleHaze,0.35));
  isleSil(g,66,HOR+1,7,3,mix(P.isle,P.isleHaze,0.45));
  isleSil(g,210,HOR+1,16,6,mix(P.isle,P.isleHaze,0.30));
  // tiny palm on the bigger islet
  wrap(210,x=>{R(g,x,HOR-5,1,6,mix(P.isle,P.isleHaze,0.2));
    for(let a=0;a<5;a++){const an=-2.4+a*0.5;for(let t=1;t<=4;t++)R(g,x+Math.cos(an)*t,HOR-5+Math.sin(an)*t-0.5,1,1,mix(P.isle,P.isleHaze,0.15));}});
})();

// MID : sea + wave highlight lines (perspective comb) ---------------
(function(){const g=midC.getContext('2d');
  for(let x=0;x<W;x++){for(let y=HOR;y<SHORE;y++){const d=(y-HOR)/(SHORE-HOR);
    let c=mix(P.wFar,P.wNear,ss(0,1,d));c=mix(c,P.wDeep,ss(0.7,1,d)*0.4);c=mix(P.sHor,c,ss(0.0,0.16,d));
    R(g,x,y,1,1,c);}}
  let yy=HOR+2.5,gap=2.0;
  while(yy<SHORE-1){const y=Math.round(yy);const d=(y-HOR)/(SHORE-HOR);const amp=0.4+d*1.3;const fnt=(1-d);
    const base=mix(P.wHi,mix(P.wFar,P.wNear,d),0.35);const col=mix(base,P.sHor,fnt*0.5);
    for(let x=0;x<W;x++){ if(((x+((TS(x,2)*3)|0)+y)%7)>=2) continue;
      const wy=y+amp*TS(x,3)+amp*0.6*TS(x,7,y*0.3);R(g,x,Math.round(wy),1,1,col);}
    gap*=1.2;yy+=gap;}
})();

// NEAR : shallow lap band (static) ---------------------------------
(function(){const g=nearC.getContext('2d');
  for(let x=0;x<W;x++){const sb=SHORE-2+Math.round(1.0*TS(x,5)+0.7*TS(x,11,1));
    for(let y=sb;y<sb+5;y++){const d=(y-sb)/5;R(g,x,y,1,1,mix(P.shallow,P.sandFar,ss(0.2,1,d)));}}
})();

// ---- foreground prop helpers ----
function shell(g,x,y,c){wrap(x,xx=>{ell(g,xx,y,2.4,2,c);R(g,xx,y-1,1,1,mix(c,'#fff',0.5));
  for(let r=-2;r<=2;r++)R(g,xx+r,y+1,1,1, mix(c,P.sandSh,0.4));});}
function starfish(g,x,y,c){wrap(x,xx=>{for(let a=0;a<5;a++){const an=-Math.PI/2+a/5*6.28;
  for(let t=0;t<3;t++)R(g,xx+Math.cos(an)*t,y+Math.sin(an)*t,1,1, t<2?c:mix(c,'#fff',0.3));}R(g,xx,y,1,1,mix(c,'#fff',0.4));});}
function rock(g,x,baseY,w,h){wrap(x,xx=>{
  // cast shadow on sand
  g.globalAlpha=0.25;ell(g,xx+w*0.3,baseY+1,w*1.05,2.2,P.rockSh);g.globalAlpha=1;
  for(let dx=-w;dx<=w;dx++){const t=dx/w;const hh=h*Math.sqrt(Math.max(0,1-t*t*0.92));
    for(let y=baseY-hh;y<=baseY;y++){const vy=(baseY-y)/Math.max(1,hh);
      let c=mix(P.rockSh,P.rock,ss(0,0.55,vy));                       // bottom shade -> mid
      if(dx<-w*0.2&&vy>0.5)c=mix(c,P.rockHi,ss(0.5,1,vy)*0.9);        // top-left highlight
      if(dx>w*0.45)c=mix(c,P.rockSh,0.4);                              // right shade
      R(g,xx+dx,y,1,1,c);}}
  // a couple cracks/speckles
  const rr=mul((x*9)|0);for(let i=0;i<3;i++){R(g,xx+(rr()*2-1)*w*0.5,baseY-1-rr()*h*0.7,1,1,P.rockDeep.slice(0,7));}
});}
function grassTuft(g,x,baseY,h,n){wrap(x,xx=>{const rr=mul((x*7+h)|0);
  for(let b=0;b<n;b++){const bx=xx+(b-(n-1)/2)*1.4;const bend=(rr()*2-1)*1.6;const bh=h*(0.7+rr()*0.5);
    for(let t=0;t<bh;t++){const px=bx+bend*(t/bh)*(t/bh);R(g,Math.round(px),baseY-t,1,1, t>bh-2?P.grassTip:(t>bh*0.4?P.grass:P.grassSh));}}
});}
function driftwood(g,x,y,len){wrap(x,xx=>{
  g.globalAlpha=0.22;ell(g,xx+len*0.5,y+2,len*0.6,2,P.rockSh);g.globalAlpha=1;
  for(let i=0;i<len;i++){const yy=y+Math.round(TS((x+i)*4,1)*0.4);
    R(g,xx+i,yy,1,1,P.driftHi);R(g,xx+i,yy+1,1,1,P.drift);R(g,xx+i,yy+2,1,1,P.driftSh);}
  R(g,xx-1,y,1,3,P.driftSh);R(g,xx+len,y,1,3,P.driftSh);
});}

function pebble(g,x,y,r,c){wrap(x,xx=>{ell(g,xx,y,r,r*0.72,c);ell(g,xx-r*0.3,y-r*0.3,r*0.5,r*0.4,mix(c,'#fff',0.4));R(g,(xx+r*0.4)|0,(y+r*0.3)|0,1,1,mix(c,'#000',0.2));});}
function seaweed(g,x,y){wrap(x,xx=>{const rr=mul((x*5)|0);const c=['#5f8a5a','#7a6e3e','#4a7a64'][(rr()*3)|0];
  for(let b=0;b<4;b++){const bx=xx+(b-1.5)*2;const h=4+(rr()*4|0);for(let t=0;t<h;t++)R(g,Math.round(bx+Math.sin(t*0.7+b)*1.6),y-t,1,1, t>h-2?mix(c,'#fff',0.3):c);}});}
function tidepool(g,x,y,w){wrap(x,xx=>{ell(g,xx,y,w,w*0.42,mix(P.sandSh,P.sandWet,0.5));ell(g,xx,y,w-1,w*0.36,P.shallow);
  ell(g,xx,y,w-2,w*0.3,mix(P.shallow,P.wMid,0.3));R(g,(xx-w*0.3)|0,y-1,2,1,mix(P.foam,P.shallow,0.2));});}
// tall palm (long-object: fills vertical space, works without sky)
function palmTree(g,bx,baseY,sc){
  const topY=baseY-Math.round(50*sc);const curve=7*sc;
  wrap(bx,x=>{
    g.globalAlpha=0.22;ell(g,x+5*sc,baseY+1,8*sc,2.4,P.palmTSh);g.globalAlpha=1; // root shadow
    // continuous trunk over every y row (no gaps)
    let cx=x;
    for(let yy=baseY;yy>=topY;yy--){const tt=(baseY-yy)/(baseY-topY);
      cx=x+Math.sin(tt*1.25)*curve;const tw=Math.max(1,(2.5-tt*1.2)*sc);
      for(let dx=-Math.ceil(tw);dx<=Math.ceil(tw);dx++){if(Math.abs(dx)>tw+0.35)continue;
        let c=P.palmT;if(dx<=-tw+0.8)c=P.palmTHi;else if(dx>=tw-0.7)c=P.palmTSh;R(g,Math.round(cx+dx),yy,1,1,c);}
      if(((baseY-yy)%3)===0)R(g,Math.round(cx-tw),yy,1,1,P.palmTSh);} // node ring hint
    const cy=topY;
    // coconuts at crown
    R(g,Math.round(cx)-1,topY+1,2,2,P.coco);R(g,Math.round(cx)+1,topY+2,2,2,P.coco);R(g,Math.round(cx),topY+1,1,1,P.cocoHi);
    // lush drooping fronds (feathered, tapering)
    const fronds=10;
    for(let f=0;f<fronds;f++){const a0=-Math.PI*0.98+f*(Math.PI*1.30/(fronds-1));
      const len=(11+(f%2?0:3)+(Math.abs(f-4.5)<1?4:0))*sc;const perpA=a0+Math.PI/2;
      for(let t=0;t<=len;t++){const tt=t/len;const droop=tt*tt*5.5*sc;
        const fx=cx+Math.cos(a0)*t,fy=topY+Math.sin(a0)*t+droop;
        const wdt=Math.max(0,(1.9*sc)*(1-tt*0.85));
        for(let w=-wdt;w<=wdt;w+=1){const px=Math.round(fx+Math.cos(perpA)*w),py=Math.round(fy+Math.sin(perpA)*w);
          R(g,px,py,1,1, w<-wdt*0.25?P.palmFhi : w>wdt*0.25?P.palmFsh : P.palmF);}
        if(t>1&&t%2===0){const sgn=(t%4===0)?1:-1;const ex=Math.round(fx+Math.cos(perpA)*(wdt+1)*sgn),ey=Math.round(fy+Math.sin(perpA)*(wdt+1)*sgn);R(g,ex,ey,1,1,sgn<0?P.palmFhi:P.palmFsh);}
        R(g,Math.round(fx),Math.round(fy),1,1,P.palmF);}
    }
    // short inner fronds -> full crown center
    for(let f=0;f<4;f++){const a0=-Math.PI*0.72+f*0.5;const len=5*sc;
      for(let t=0;t<=len;t++){const fx=Math.round(cx+Math.cos(a0)*t),fy=Math.round(topY+Math.sin(a0)*t+(t/len)*(t/len)*2*sc);
        R(g,fx,fy,1,1,P.palmF);R(g,fx,fy-1,1,1,P.palmFhi);}}
  });
}
// GND : pastel sand (relief) + rocks + grass + driftwood + shells ---
(function(){const g=gndC.getContext('2d');
  const top=x=> SHORE+2 + Math.round(1.0*TS(x,3)+0.7*TS(x,6,1));
  const n1=vn(16,8,5),n2=vn(8,6,17);const hf=(x,y)=>0.6*n1(x,y)+0.4*n2(x,y);
  for(let x=0;x<W;x++){const st=top(x);
    for(let y=st;y<H;y++){const d=(y-st)/Math.max(1,H-st);const con=0.28+ss(0,1,d)*0.6;
      const gx=hf(x+1,y)-hf(x-1,y),gy=hf(x,y+1)-hf(x,y-1);let light=(-(gx*0.7+gy*1.0))*con*2.4;
      let base=mix(P.sandFar,P.sandNear,ss(0,1,d));
      base=mix(P.sandWet,base,ss(0.0,0.24,d));         // wet sand near the water (cool/dark)
      let c= light>0.16?mix(base,P.sandHi,Math.min(1,(light-0.16)/0.5)) : light<-0.16?mix(base,P.sandSh,Math.min(1,(-light-0.16)/0.5)) : base;
      c=mix(P.sandHaze,c,ss(0.0,0.12,d));R(g,x,y,1,1,c);}
    R(g,x,top(x),1,1,mix(P.sandHi,P.foam,0.45));        // bright wet rim
  }
  // wet ripple arcs near the waterline
  for(let i=0;i<3;i++){const ry=SHORE+5+i*3;const col=mix(P.sandHi,P.shallow,0.18-i*0.04);
    for(let x=0;x<W;x++){if(((x+i)%4)<2)continue;R(g,x,Math.round(ry+1.2*TS(x,6,i)+0.8*TS(x,11,i+1)),1,1,col);}}
  // wet ripple sheen lines just below the waterline (clearer wet-sand structure)
  for(let i=0;i<4;i++){const ry=SHORE+3+i*2.3;const col=mix(P.sandHi,P.shallow,0.22-i*0.04);
    for(let x=0;x<W;x++){if(((x+i*2)%4)<2)continue;R(g,x,Math.round(ry+1.1*TS(x,6,i)+0.7*TS(x,11,i+1)),1,1,col);}}
  // seaweed / kelp washed up near the waterline (grouped)
  [22,118,200].forEach(bx=>{seaweed(g,bx,SHORE+6);seaweed(g,bx+4,SHORE+7);});
  // tide pools catching moonlight
  tidepool(g,86,SHORE+9,7);tidepool(g,176,SHORE+12,5);
  // pebble clusters (grouped, rest areas)
  [[58,118],[150,122],[236,116]].forEach(p=>{const rr=mul(p[0]|0);for(let k=0;k<4;k++)pebble(g,p[0]+(rr()*2-1)*7,p[1]+(rr()*2-1)*3,1+rr()*1.4, ['#9a93b0','#b3a890','#8b86a8'][(rr()*3)|0]);});
  // beach grass clumps along the back of the sand (grouped)
  [30,128,238].forEach(bx=>{const by=top(bx)+3;grassTuft(g,bx,by,6,5);grassTuft(g,bx+6,by+1,5,4);grassTuft(g,bx-5,by+1,4,3);});
  // driftwood
  driftwood(g,150,118,16);
  // foreground rock clusters with shells/starfish/barnacles
  function rockCluster(cx,by,scale){
    rock(g,cx,by,7*scale,7*scale);rock(g,cx+8*scale,by+1,4.5*scale,4.5*scale);
    starfish(g,cx-2,by-5*scale,P.starfish);
    R(g,cx+2,by-4*scale,1,1,P.barn);R(g,cx+3,by-3*scale,1,1,P.barn);
  }
  rockCluster(70,122,1.1);
  rockCluster(206,120,0.9);
  // shell / starfish scatter clusters (grouped, rest areas)
  const anchors=[[44,0.55],[100,0.78],[176,0.6],[244,0.82]];const ar=mul(91);
  anchors.forEach(a=>{const by=top(a[0])+(H-top(a[0]))*a[1];
    shell(g,a[0],by, ar()<0.5?P.shellA:P.shellB);
    if(ar()<0.6)starfish(g,a[0]+(ar()*2-1)*8,by+(ar()*2-1)*3,P.starfish);
    shell(g,a[0]+(ar()*2-1)*7,by+(ar()*2-1)*3, ar()<0.5?P.shellA:P.shellB);});
  // moonlit sand sparkle (grouped sparse)
  const sr=mul(303);for(let i=0;i<20;i++){const x=sr()*W,s=0.2+sr()*0.7,y=top(x)+(H-top(x))*s;R(g,x,y,1,1,mix(P.sandHi,'#ffffff',0.5));}
  // tall palms (long-objects framing the scene; away from the moon)
  palmTree(g,44,116,1.0);
  palmTree(g,226,112,0.78);
})();

// ---------- compose ----------
const spd={sky:.05,far:.16,mid:.4,near:.66,gnd:1.0};
function layd(g,cv,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(cv,-o,0);g.drawImage(cv,W-o,0);}
const main=document.getElementById('main'),mg=main.getContext('2d');
const strip=document.getElementById('strip'),sg=strip.getContext('2d');
const show={sky:1,far:1,mid:1,near:1,gnd:1};
function moonpath(t,mx){
  for(let y=HOR+1;y<SHORE;y++){const d=(y-HOR)/(SHORE-HOR);
    const halfw=2+d*9;const wob=Math.sin(t*1.8+y*0.55)*2.2*d+Math.sin(t*1.1+y*0.3)*1.2;const cxc=mx+wob;
    const dashes=1+Math.round(d*3);
    for(let k=0;k<dashes;k++){const off=(k-(dashes-1)/2)*(halfw/Math.max(1,dashes));
      const px=cxc+off+Math.sin(t*2.4+y*0.7+k)*1.4;const fall=1-Math.min(1,Math.abs(off)/(halfw+2));
      const a=(0.25+0.55*fall)*(0.55+0.45*Math.sin(t*3+y*0.9+k*1.7))*(1-0.35*d);
      mg.globalAlpha=Math.max(0,a);const len=1+(d*2|0);for(let l=0;l<len;l++)R(mg,((px+l)%W+W)%W,y,1,1,P.wMoon);}}
  mg.globalAlpha=1;
}
function foam(t){const adv=Math.sin(t*1.2)*2.0;const rr=mul(55);
  for(let x=0;x<W;x++){const fy=SHORE+adv+1.3*TS(x,6)+0.8*TS(x,13,1);if(rr()<0.45)continue;
    mg.globalAlpha=0.85;R(mg,x,Math.round(fy),1,1,P.foam);if(rr()<0.4)R(mg,x,Math.round(fy)-1,1,1,mix(P.foam,P.shallow,0.3));}
  mg.globalAlpha=0.35;for(let x=0;x<W;x++){const fy=SHORE+adv+2+1.3*TS(x,6);R(mg,x,Math.round(fy)+1,1,1,mix(P.foam,P.shallow,0.5));}mg.globalAlpha=1;
}
const glints=[];{const r=mul(77);for(let i=0;i<10;i++)glints.push({x:r()*W,y:HOR+4+r()*(SHORE-HOR-6),ph:r()*6.28,sp:2+r()*2});}
function compose(t){
  mg.clearRect(0,0,W,H);const cam=window.__CAM;
  if(show.sky)layd(mg,skyC,cam*spd.sky);
  if(show.far)layd(mg,farC,cam*spd.far);
  if(show.mid)layd(mg,midC,cam*spd.mid);
  const moonScreenX=((MX-Math.floor(cam*spd.sky))%W+W)%W;
  if(show.mid){moonpath(t,moonScreenX);
    glints.forEach(gl=>{const xx=((gl.x-cam*spd.mid)%W+W)%W;const a=0.2+0.5*Math.sin(t*gl.sp+gl.ph);mg.globalAlpha=Math.max(0,a);R(mg,xx,gl.y,1,1,P.wHi);});mg.globalAlpha=1;}
  if(show.near)layd(mg,nearC,cam*spd.near);
  if(show.near)foam(t);
  if(show.gnd)layd(mg,gndC,cam*spd.gnd);
  sg.clearRect(0,0,W,78);sg.drawImage(main,0,50,W,78,0,0,W,78);
}
window.__L={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
window.frame=(tms)=>compose(tms/1000);
let playing=true,t0=null,ct=0;
function loop(ts){if(t0==null)t0=ts;if(playing)ct=(ts-t0)/1000;compose(ct);requestAnimationFrame(loop);}
requestAnimationFrame(loop);
(function(){const ui=document.getElementById('ui');if(!ui||!ui.appendChild)return;
  const mb=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;ui.appendChild(b);return b;};
  mb('⏸停止',function(){playing=!playing;this.textContent=playing?'⏸停止':'▶再生';});
  ['sky','far','mid','near','gnd'].forEach(k=>mb(k,function(){show[k]=!show[k];this.style.opacity=show[k]?1:.4;}));
})();

};
