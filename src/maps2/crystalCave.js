window.__MAP_crystalCave = function(document, window, requestAnimationFrame){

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
  bTop:'#1f1730', bMid:'#2e2248', bLow:'#3f3361',
  rock:'#574a74', rockHi:'#7c6c9e', rockSh:'#3a3052', rockDeep:'#281f3c',
  cMain:'#b48fe0', cHi:'#e8cfff', cEdge:'#7e57b6', cGlow:'#c4a0f0',
  cCyan:'#8fdce0', cCyanHi:'#d2f7f9', cCyanEdge:'#4f97a0', cCyanGlow:'#9fe2e6',
  cPink:'#ff9ed8', cPinkHi:'#ffd6ef', cPinkEdge:'#c862a4', cPinkGlow:'#ffb6e4',
  pool:'#241d40', poolHi:'#5e4f92', mote:'#dcc6ff', mote2:'#a8e6e6',
  hazeFloor:'#3a3158',
};
const PAL={ main:{m:P.cMain,hi:P.cHi,e:P.cEdge,gl:P.cGlow},
           cyan:{m:P.cCyan,hi:P.cCyanHi,e:P.cCyanEdge,gl:P.cCyanGlow},
           pink:{m:P.cPink,hi:P.cPinkHi,e:P.cPinkEdge,gl:P.cPinkGlow} };
const BANK=108, WATER=113;
const floorY=x=> 98 + Math.round(1.0*TS(x,3)+0.7*TS(x,6,1));
const waterY=x=> WATER + Math.round(2.6*TS(x,2,0.6)+1.7*TS(x,5,1.7)+0.9*TS(x,9,0.2)); // wavy pool edge
const CRY=[ {x:44,s:1.05,p:'main',sd:31},{x:98,s:0.78,p:'cyan',sd:7},{x:150,s:1.12,p:'main',sd:113},{x:206,s:0.86,p:'pink',sd:59} ];
const NEARC=[ {x:18,s:1.28,p:'main',sd:23},{x:236,s:1.16,p:'cyan',sd:29} ];

const backC=mk(), farC=mk(), midC=mk(), nearC=mk(), gndC=mk();

// ---- crystal helpers ----
function shard(g,x,baseY,h,w,pal,lean){
  const tipY=baseY-h;lean=lean||0;
  for(let yy=Math.round(tipY);yy<=baseY;yy++){const tt=(yy-tipY)/h;
    const ww=Math.max(0.5,w*Math.min(1,tt*2.2));const cx=x+lean*(1-tt);
    for(let dx=-Math.ceil(ww);dx<=Math.ceil(ww);dx++){if(Math.abs(dx)>ww)continue;const rel=dx/ww;
      let c= rel<-0.42?pal.hi : rel<0.0?pal.m : rel<0.5?mix(pal.m,pal.e,0.55) : pal.e;
      R(g,Math.round(cx+dx),yy,1,1,c);}
    R(g,Math.round(cx-ww*0.42),yy,1,1,mix(pal.hi,'#ffffff',0.5)); // facet ridge
  }
  R(g,Math.round(x-w*0.18),Math.round(tipY+h*0.42),1,1,'#ffffff'); // inner sparkle
  R(g,Math.round(x),Math.round(tipY),1,1,'#ffffff');               // tip
}
function crystalCluster(g,x,baseY,sc,pal,glow,seed){
  const rr=mul(seed||((x*13)|0));
  if(glow){g.globalAlpha=0.09;for(let r=8*sc;r>3;r-=3)ell(g,x,baseY-12*sc,r,r*1.2,pal.gl);g.globalAlpha=1;}
  const type=rr();
  if(type<0.34){ // bold spire + companions
    shard(g,x,baseY,(20+rr()*9)*sc,(4.4+rr()*1.2)*sc,pal,(rr()*2-1));
    shard(g,x-5*sc,baseY,(9+rr()*6)*sc,(2.8+rr())*sc,pal,-2*sc);
    if(rr()<0.6)shard(g,x+6*sc,baseY,(8+rr()*6)*sc,(2.6+rr())*sc,pal,2.5*sc);
  } else if(type<0.67){ // chunky jagged cluster
    const n=3+Math.floor(rr()*2);
    for(let i=0;i<n;i++){const ctr=(n-1)/2;const off=(i-ctr)*(4+rr()*1.4)*sc;
      shard(g,x+off,baseY,(8+rr()*14*(1-Math.abs(i-ctr)/n))*sc,(2.8+rr()*1.6)*sc,pal,off*0.2);}
  } else { // medium fan
    shard(g,x,baseY,(15+rr()*8)*sc,(3.8+rr())*sc,pal,(rr()*2-1));
    shard(g,x-6*sc,baseY,(10+rr()*6)*sc,(3+rr())*sc,pal,-2.2*sc);
    shard(g,x+6*sc,baseY,(9+rr()*6)*sc,(3+rr())*sc,pal,2.6*sc);
  }
}
function shardDown(g,x,topY,h,w,pal,lean){lean=lean||0;
  for(let yy=Math.round(topY);yy<=topY+h;yy++){const tt=(yy-topY)/h;
    const ww=Math.max(0.5,w*(1-tt*0.92));const cx=x+lean*tt;
    for(let dx=-Math.ceil(ww);dx<=Math.ceil(ww);dx++){if(Math.abs(dx)>ww)continue;const rel=dx/ww;
      let c= rel<-0.42?pal.hi : rel<0.0?pal.m : rel<0.5?mix(pal.m,pal.e,0.55):pal.e;R(g,Math.round(cx+dx),yy,1,1,c);}
    R(g,Math.round(cx-ww*0.42),yy,1,1,mix(pal.hi,'#ffffff',0.5));}
  R(g,Math.round(x+lean),Math.round(topY+h),1,1,'#ffffff');
}
function hangCluster(g,x,topY,sc,pal,glow,seed){
  const rr=mul(seed||((x*7)|0));
  // rough rock SHELF (wider than tall) -> clear root, not a round cap
  for(let dx=-6*sc;dx<=6*sc;dx++){const hh=2.4*sc*(1-Math.abs(dx)/(7*sc))+1;
    for(let dy=-hh;dy<=1.6*sc;dy++){let c=dy<-hh*0.3?P.rockHi:(dy>0.6?P.rockSh:P.rock);R(g,Math.round(x+dx),Math.round(topY+dy),1,1,c);}}
  R(g,Math.round(x-5*sc),Math.round(topY+1.6*sc),Math.max(1,10*sc),1,P.rockDeep);
  if(glow){g.globalAlpha=0.09;for(let r=8*sc;r>3;r-=3)ell(g,x,topY+11*sc,r,r*1.2,pal.gl);g.globalAlpha=1;}
  // chunky, fairly short downward crystals from the shelf (no thin tentacles)
  shardDown(g,x,topY+1,(16+rr()*8)*sc,(4.2+rr())*sc,pal,0);
  shardDown(g,x-5*sc,topY+1,(11+rr()*6)*sc,(3+rr())*sc,pal,-1*sc);
  shardDown(g,x+5*sc,topY+1,(12+rr()*6)*sc,(3.2+rr())*sc,pal,1*sc);
}
function stalactite(g,x,topY,len,w){wrap(x,xx=>{for(let yy=topY;yy<=topY+len;yy++){const tt=(yy-topY)/len;const ww=Math.max(0.5,w*(1-tt));
  for(let dx=-Math.ceil(ww);dx<=Math.ceil(ww);dx++){if(Math.abs(dx)>ww)continue;const rel=dx/ww;
    let c=rel<-0.1?P.rockHi:rel>0.3?P.rockDeep:P.rock;R(g,Math.round(xx+dx),yy,1,1,c);}}});}
function crystalStalactite(g,x,topY,rockLen,sc,pal,seed){
  const rr=mul(seed||((x*7)|0));const tipY=topY+rockLen;
  // thicker stalactite (rock the crystals grow out of)
  stalactite(g,x,topY,rockLen,4.2*sc);
  // crystals encrusting the lower rock at staggered heights, hugging it (not a dangling pod)
  if(true){g.globalAlpha=0.09;for(let r=8*sc;r>3;r-=3)ell(g,x,tipY+5*sc,r,r*1.2,pal.gl);g.globalAlpha=1;}
  shardDown(g,x,        tipY-5*sc, (15+rr()*6)*sc, (3.8+rr())*sc, pal, 0);
  shardDown(g,x-3.5*sc, tipY-9*sc, (9+rr()*5)*sc,  (2.7+rr())*sc, pal, -2.4*sc);
  shardDown(g,x+3.5*sc, tipY-8*sc, (11+rr()*5)*sc, (2.9+rr())*sc, pal, 2.4*sc);
  shardDown(g,x-1.5*sc, tipY-12*sc,(6+rr()*3)*sc,  (2.1)*sc,      pal, -3.4*sc);
  shardDown(g,x+1.8*sc, tipY-12*sc,(6+rr()*3)*sc,  (2.1)*sc,      pal, 3.2*sc);
}

// BACK : dark cave gradient + depth haze + faint distant glow ------
(function(){const g=backC.getContext('2d');
  const col=ty=>{const st=[[0,P.bTop],[0.6,P.bMid],[1,P.bLow]];
    for(let i=0;i<st.length-1;i++){if(ty>=st[i][0]&&ty<=st[i+1][0]){const f=(ty-st[i][0])/(st[i+1][0]-st[i][0]);return mix(st[i][1],st[i+1][1],f);}}return P.bLow;};
  for(let y=0;y<H;y++){const c0=col(y/(H-1)),c1=col((y+1)/(H-1));for(let x=0;x<W;x++)dp(g,x,y,c0,c1,0.5);}
  [[70,92,'#6a52a0'],[180,96,'#4f7f96']].forEach(q=>{g.globalAlpha=0.10;for(let r=24;r>5;r-=4)ell(g,q[0],q[1],r,r*0.8,q[2]);g.globalAlpha=1;});
  for(let x=0;x<W;x++)for(let y=0;y<10;y++){g.globalAlpha=0.5*ss(10,0,y);R(g,x,y,1,1,P.bTop);}g.globalAlpha=1;
})();

// FAR : hazy distant crystals (strong aerial) ----------------------
(function(){const g=farC.getContext('2d');
  const haze=p=>({m:mix(p.m,P.bMid,0.62),hi:mix(p.hi,P.bMid,0.55),e:mix(p.e,P.bMid,0.62),gl:p.gl});
  crystalCluster(g,30,BANK-3,0.5,haze(PAL.main),true,3);
  crystalCluster(g,120,BANK-2,0.46,haze(PAL.cyan),true,9);
  crystalCluster(g,178,BANK-3,0.54,haze(PAL.pink),true,15);
  crystalCluster(g,238,BANK-2,0.48,haze(PAL.main),true,21);
  [16,60,104,150,196,232].forEach((x,i)=>stalactite(g,x,0,7+(i%3)*3,2));
})();

// MID : ceiling + stalactites + crystal-tipped stalactites + floor crystals
(function(){const g=midC.getContext('2d');
  for(let x=0;x<W;x++){const cb=10+Math.round(3*TS(x,3)+2*TS(x,7,1)+2*TS(x,5,2));
    for(let y=0;y<cb;y++){const d=y/cb;R(g,x,y,1,1, y>cb-2?P.rockSh:mix(P.rockDeep,P.rock,d*0.4));}}
  [[16,46],[84,58],[150,50],[186,62],[244,54]].forEach((s,i)=>stalactite(g,s[0],10+Math.round(2*TS(s[0],3)),s[1],3-(i%2)));
  [[48,'cyan',5],[118,'main',13],[222,'pink',19]].forEach(h=>crystalStalactite(g,h[0],11,44,0.85,PAL[h[1]],h[2]));
  CRY.forEach(c=>crystalCluster(g,c.x,BANK,c.s,PAL[c.p],true,c.sd));
})();

// NEAR : big foreground crystals -----------------------------------
(function(){const g=nearC.getContext('2d');
  NEARC.forEach(c=>crystalCluster(g,c.x,WATER+1,c.s,PAL[c.p],true,c.sd));
  stalactite(g,255,0,20,4);
})();

// GND : rocky bank (relief + aerial perspective) + wavy pool edge --
(function(){const g=gndC.getContext('2d');
  const n1=vn(16,7,9),n2=vn(8,5,23);const hf=(x,y)=>0.6*n1(x,y)+0.4*n2(x,y);
  for(let x=0;x<W;x++){const st=floorY(x),wy=waterY(x);
    // rocky bank top..waterline
    for(let y=st;y<wy;y++){const d=(y-st)/Math.max(1,wy-st);const con=0.35+d*0.95;
      const gx=hf(x+1,y)-hf(x-1,y),gy=hf(x,y+1)-hf(x,y-1);let light=(-(gx*0.8+gy*1.1))*con*3.2;
      let c= light>0.4?mix(P.rock,P.rockHi,Math.min(1,(light-0.4)/0.7)) : light<-0.4?mix(P.rock,P.rockDeep,Math.min(1,(-light-0.4)/0.7)) : (light<-0.1?mix(P.rock,P.rockSh,(-light-0.1)/0.3):P.rock);
      c=mix(P.hazeFloor,c,ss(0.0,0.55,d));            // AERIAL: far(top) hazed, near(water) clear
      R(g,x,y,1,1,c);}
    // (top-edge bright rim removed)
    // wet edge just above waterline (darker, glossy)
    R(g,x,wy-1,1,1,mix(P.rock,P.pool,0.5));
    // water body
    for(let y=wy;y<H;y++){const d=(y-wy)/(H-wy);R(g,x,y,1,1,mix(P.pool,P.bTop,d*0.5));}
    R(g,x,wy,1,1,mix(P.poolHi,P.cGlow,0.18));          // waterline glimmer
  }
  // little rocks/crystal bits breaking up the shoreline (irregular edge)
  const rr=mul(303);[20,70,110,158,200,238].forEach(bx=>{const wy=waterY(bx);
    ell(g,bx,wy-1,2+rr()*1.5,1.6,P.rockSh);ell(g,bx-0.6,wy-1.6,1.4,1.1,P.rockHi);
    if(rr()<0.5)crystalCluster(g,bx+ (rr()*8-4),wy-1,0.32,PAL[['cyan','main','pink'][(rr()*3)|0]],true,(bx*5)|0);});
  // scattered small floor crystals on the bank (grouped)
  [[88,'cyan'],[132,'main'],[176,'pink']].forEach(s=>crystalCluster(g,s[0],floorY(s[0])+5,0.36,PAL[s[1]],true,(s[0]*9)|0));
})();

// ---------- compose ----------
const spd={back:.08,far:.2,mid:.42,near:.68,gnd:1.0};
function layd(g,cv,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(cv,-o,0);g.drawImage(cv,W-o,0);}
const main=document.getElementById('main'),mg=main.getContext('2d');
const strip=document.getElementById('strip'),sg=strip.getContext('2d');
const show={back:1,far:1,mid:1,near:1,gnd:1};
const motes=[];{const r=mul(91);for(let i=0;i<16;i++)motes.push({x:r()*W,y:58+r()*50,ph:r()*6.28,sp:3+r()*4,dr:r()*0.6+0.2,sz:r()<0.4?2:1,hue:r()<0.5?P.mote:P.mote2});}
// reflection of floor crystals in the pool, at each crystal's screen-x (animated)
function reflections(t,cam){
  [{l:'mid',a:CRY},{l:'near',a:NEARC}].forEach(grp=>{const sp=spd[grp.l];
    grp.a.forEach(c=>{const sx=((c.x-cam*sp)%W+W)%W;const gl=PAL[c.p].gl;const bw=2.4*c.s;const wy=waterY(Math.round(sx));
      for(let yy=wy+1;yy<H;yy++){const d=(yy-wy)/(H-wy);
        const a=(1-d)*0.55*(0.7+0.3*Math.sin(t*2.2+yy*0.6));
        const jit=Math.round((1.6*Math.sin(t*1.6+yy*0.5)+0.8*Math.sin(t*0.9+yy))*Math.min(1,d*2));
        mg.globalAlpha=Math.max(0,a);
        for(let dx=-bw;dx<=bw;dx++){const ff=1-Math.abs(dx)/(bw+1);R(mg,((sx+dx+jit)%W+W)%W,yy,1,1,mix(P.pool,gl,ff*0.85));}}
    });});
  mg.globalAlpha=1;
}
function compose(t){
  mg.clearRect(0,0,W,H);const cam=window.__CAM;
  if(show.back)layd(mg,backC,cam*spd.back);
  if(show.far)layd(mg,farC,cam*spd.far);
  if(show.mid)layd(mg,midC,cam*spd.mid);
  if(show.mid)CRY.forEach((c,i)=>{const sx=((c.x-cam*spd.mid)%W+W)%W;const pulse=0.09+0.09*Math.sin(t*1.6+i*1.3);
    mg.globalAlpha=pulse;for(let r=13*c.s;r>4;r-=4)ell(mg,sx,BANK-12*c.s,r,r*1.1,PAL[c.p].gl);mg.globalAlpha=1;});
  if(show.near)layd(mg,nearC,cam*spd.near);
  if(show.gnd)layd(mg,gndC,cam*spd.gnd);
  if(show.gnd)reflections(t,cam);
  // pool surface shimmer lines
  if(show.gnd)for(let x=0;x<W;x++){const wy=waterY(x);for(let k=0;k<3;k++){const yy=wy+2+k*3;
    if(((x+(TS(x,3,t)*4|0))%9)>=2)continue;mg.globalAlpha=0.08+0.08*Math.sin(t*2+yy*0.6+x*0.2);R(mg,x,yy,1,1,mix(P.poolHi,P.cGlow,0.3));}}mg.globalAlpha=1;
  // floating glowing spores
  motes.forEach(m=>{const yy=m.y-((t*m.sp+m.ph*7)%52);const ay=((yy%H)+H)%H;
    const xx=((m.x-cam*spd.mid+Math.sin(t*m.dr+m.ph)*5)%W+W)%W;
    mg.globalAlpha=Math.max(0,0.3+0.4*Math.sin(t*2.2+m.ph));R(mg,xx,ay,m.sz,m.sz,m.hue);});mg.globalAlpha=1;
  sg.clearRect(0,0,W,78);sg.drawImage(main,0,50,W,78,0,0,W,78);
}
window.__L={back:backC,far:farC,mid:midC,near:nearC,gnd:gndC};
window.frame=(tms)=>compose(tms/1000);
let playing=true,t0=null,ct=0;
function loop(ts){if(t0==null)t0=ts;if(playing)ct=(ts-t0)/1000;compose(ct);requestAnimationFrame(loop);}
requestAnimationFrame(loop);
(function(){const ui=document.getElementById('ui');if(!ui||!ui.appendChild)return;
  const mb=(t,f)=>{const b=document.createElement('button');b.textContent=t;b.onclick=f;ui.appendChild(b);return b;};
  mb('⏸停止',function(){playing=!playing;this.textContent=playing?'⏸停止':'▶再生';});
  ['back','far','mid','near','gnd'].forEach(k=>mb(k,function(){show[k]=!show[k];this.style.opacity=show[k]?1:.4;}));
})();

};
