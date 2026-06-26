window.__MAP_candyForest = function(document, window, requestAnimationFrame){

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
const TS=(x,k,p)=>Math.sin(x*(Math.PI*2*k/W)+(p||0)); // tileable sine
// tileable value noise (periodic in x, period W). cpx must divide W (8/16/32...)
function vn(cpx,cpy,seed){const nx=Math.round(W/cpx);const sm=t=>t*t*(3-2*t);
  const hash=(i,j)=>{i=((i%nx)+nx)%nx;let n=(Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(seed,2246822519))>>>0;
    n=Math.imul(n^(n>>>13),1274126177)>>>0;return ((n^(n>>>16))>>>0)/4294967296;};
  return (x,y)=>{const fx=x/cpx,fy=y/cpy,ix=Math.floor(fx),iy=Math.floor(fy),tx=sm(fx-ix),ty=sm(fy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);
    return (a*(1-tx)+b*tx)*(1-ty)+(c*(1-tx)+d*tx)*ty;};}

// ---------- palette ----------
const P={
  skyTop:'#c3aeec', skyMid:'#f2c2dc', skyLow:'#ffd9c6', skyBot:'#ffe9d2',
  glow:'#fff3df', haze:'#ecd6e6',
  cloud:'#fff4fb',
  trunkA:'#ef6c92', trunkB:'#fff2f7', trunkSh:'#c64d72',
  crowns:[ '#ff9ec6', '#9be6c4', '#a6d6f2', '#c4a6ea' ],
  capW:'#fdf1f5', capR:'#ee5273', capRsh:'#cf3a5b', stem:'#ffe7cf', stemSh:'#e3bd91',
  gum:[ '#ff8db0','#7fd7a6','#8fc4f0','#b98fe6','#ffcf6e' ],
  // grass ground (relief-shaded, candy-pastel)
  gFar:'#88cf79', gNear:'#9cdd8b', gSh:'#71c069', gDeep:'#5fb15b',
  gHi:'#b6ec9c', gHi2:'#d4f7b6', gEdge:'#e4fbc8', gHaze:'#e1eed7',
  fPetal:[ '#ffffff','#ffd9ec','#fff3a8','#ffc0dd','#c9b3ff' ],
  fCenter:[ '#ffd05a','#ff9ec6','#ffffff' ],
  spr:[ '#ff6f9c','#5fd0a0','#6fb6f0','#ffd05a','#c98cf0','#ffffff' ],
};

// vertical layout (compact, sits inside taskbar band y50..128)
const G_BACK=98;                 // far edge of ground top-surface (tree bases)
const surfTopY=x=> G_BACK + Math.round(1.1*TS(x,3)+0.7*TS(x,6,1));
const frontY  =x=> 113 + Math.round(0.7*TS(x,4,0.5)); // near edge -> drops to a front face

const skyC=mk(), farC=mk(), midC=mk(), nearC=mk(), gndC=mk();

// SKY (thin; glow bleeds into band top) -----------------------------
(function(){const g=skyC.getContext('2d');
  const col=ty=>{const st=[[0,P.skyTop],[0.40,P.skyMid],[0.74,P.skyLow],[1,P.skyBot]];
    for(let i=0;i<st.length-1;i++){if(ty>=st[i][0]&&ty<=st[i+1][0]){const f=(ty-st[i][0])/(st[i+1][0]-st[i][0]);return mix(st[i][1],st[i+1][1],f);}}return P.skyBot;};
  for(let y=0;y<H;y++){const c0=col(y/(H-1)),c1=col((y+1)/(H-1));for(let x=0;x<W;x++)dp(g,x,y,c0,c1,0.5);}
  const sx=74,sy=44;g.globalAlpha=0.08;for(let r=46;r>9;r-=6)ell(g,sx,sy,r,r*0.9,P.glow);
  g.globalAlpha=0.42;ell(g,sx,sy,7,7,P.glow);g.globalAlpha=0.8;ell(g,sx,sy,4,4,'#fffaf0');g.globalAlpha=1;
})();

// FAR : distant forest (small, high=far, very hazy) -----------------
function canopyBand(g,topY,amp,k,crownCol,underCol,underBot,rad){
  for(let x=0;x<W;x++){const cy=topY+amp*TS(x,k)+amp*0.45*TS(x,k*2,1.3);
    for(let y=Math.floor(cy);y<underBot;y++)R(g,x,y,1,1,underCol);}
  const step=8;for(let i=0;i<=W/step;i++){const bx=i*step;
    const cy=topY+amp*TS(bx,k)+amp*0.45*TS(bx,k*2,1.3);const r=rad+1.6*TS(bx,k*3,0.6);
    wrap(bx,x=>{ell(g,x,cy,r,r*0.8,crownCol);ell(g,x-r*0.3,cy-r*0.3,r*0.45,r*0.36,mix(crownCol,'#ffffff',0.13));});}
  const tr=mul((topY*7)|0);for(let i=0;i<6;i++){const bx=tr()*W;const cy=topY+amp*TS(bx,k);
    wrap(bx,x=>{for(let y=cy+amp+1;y<underBot;y++)R(g,x,y,1,1,mix(underCol,'#5a4670',0.30));});}
}
(function(){const g=farC.getContext('2d');
  // soft cloud high
  (function(cx,cy,w){const c=mix(P.cloud,P.skyMid,0.2);g.globalAlpha=0.26;
    ell(g,cx,cy,w,w*0.42,c);ell(g,cx-w*0.45,cy,w*0.5,w*0.32,c);ell(g,cx+w*0.4,cy,w*0.45,w*0.3,c);
    ell(g,cx,cy-w*0.26,w*0.4,w*0.3,c);g.globalAlpha=1;})(160,28,12);
  // distant forest LOWERED (sits down near the horizon) + heavily hazed
  canopyBand(g,71,3, 5, mix('#9d7fb8',P.haze,0.60), mix('#8f6fac',P.haze,0.56), 95, 3.8);
  canopyBand(g,79,4, 7, mix('#a07cc0',P.haze,0.42), mix('#8d6aa6',P.haze,0.38),100, 4.6);
  // hazy distant grass floor (lowered)
  for(let x=0;x<W;x++){const ty=96+Math.round(0.7*TS(x,4,0.5));
    for(let y=ty;y<H;y++){const d=(y-ty)/(H-ty);R(g,x,y,1,1,mix(P.gHaze,mix(P.gFar,P.haze,0.45),ss(0,0.6,d)));}}
})();

// helper: small candy tree -----------------------------------------
function candyTree(g,bx,baseY,h,cr,base){
  const tw=Math.max(2,cr*0.26);const topY=baseY-h;
  const hi=mix(base,'#ffffff',0.45), sh=mix(base,'#3a2a48',0.30);
  wrap(bx,x=>{
    for(let py=topY;py<=baseY;py++)for(let dx=-tw/2;dx<=tw/2;dx++){
      const px=x+dx;const stripe=(Math.floor((px-py)/2.2)%2+2)%2;let c=stripe?P.trunkA:P.trunkB;
      if(dx<=-tw/2+0.6)c=mix(c,'#ffffff',0.4);else if(dx>=tw/2-0.6)c=P.trunkSh;R(g,px,py,1,1,c);}
    const cy=topY-cr*0.45;const puffs=[[0,0,cr],[-cr*0.7,cr*0.22,cr*0.7],[cr*0.7,cr*0.22,cr*0.72],[-cr*0.35,-cr*0.5,cr*0.6],[cr*0.42,-cr*0.46,cr*0.58]];
    puffs.forEach(p=>ell(g,x+p[0],cy+p[1],p[2],p[2]*0.9,base));
    g.globalAlpha=0.5;puffs.forEach(p=>ell(g,x+p[0],cy+p[1]+p[2]*0.45,p[2]*0.85,p[2]*0.4,sh));
    puffs.forEach(p=>ell(g,x+p[0]-p[2]*0.30,cy+p[1]-p[2]*0.32,p[2]*0.36,p[2]*0.3,hi));g.globalAlpha=1;
    const rng=mul((bx*13+h)|0);for(let s=0;s<5;s++){const a=rng()*1.6+3.5,rr=cr*(0.3+rng()*0.5);
      R(g,x+Math.cos(a)*rr,cy+Math.sin(a)*rr*0.9,1,1,mix(hi,'#ffffff',0.5));}
  });
}
// MID : compact grove (smaller/lower => more distant) ---------------
(function(){const g=midC.getContext('2d');
  const back=[[26,G_BACK-1,12,5],[112,G_BACK-1,13,6],[150,G_BACK-1,12,5],[238,G_BACK-1,13,6]];
  back.forEach((t,i)=>candyTree(g,t[0],t[1],t[2],t[3],mix(P.crowns[i%4],P.haze,0.46)));
  const front=[
    [42,G_BACK,17,8,P.crowns[0]],[58,G_BACK,20,9,P.crowns[1]],[74,G_BACK,15,7,P.crowns[2]],
    [168,G_BACK,18,8,P.crowns[3]],[184,G_BACK,21,10,P.crowns[0]],[200,G_BACK,16,7,P.crowns[2]],
  ];
  front.sort((a,b)=>a[3]-b[3]).forEach(t=>candyTree(g,t[0],t[1],t[2],t[3],t[4]));
})();

// helper: peppermint mushroom + gumdrop (near foreground) ----------
function shroom(g,bx,baseY,sc){
  wrap(bx,x=>{
    const stemW=5*sc,stemH=14*sc,capR=15*sc,capH=11*sc;const stemTop=baseY-stemH;
    for(let py=stemTop;py<=baseY;py++){const r=stemW*(0.5+0.12*ss(stemTop,baseY,py));
      for(let dx=-r;dx<=r;dx++){let c=P.stem;if(dx<=-r+0.8)c=mix(c,'#fff',0.4);else if(dx>=r-0.9)c=P.stemSh;R(g,x+dx,py,1,1,c);}}
    const apexY=stemTop-capH;
    for(let py=Math.floor(apexY);py<=stemTop+1;py++){const ry=(py-apexY)/(stemTop+1-apexY);
      const half=capR*Math.sqrt(Math.max(0,1-(1-ry)*(1-ry)));
      for(let dx=-half;dx<=half;dx++){const dy=py-stemTop;const ang=Math.atan2(dy-1,dx);const dist=Math.hypot(dx,dy-1);
        const sw=ang*2.6+dist*0.42;const stripe=((Math.floor(sw/0.95)%2)+2)%2;let c=stripe?P.capR:P.capW;
        if(dx>half*0.45&&ry>0.55)c=stripe?P.capRsh:mix(P.capW,'#e7b8c6',0.4);R(g,x+dx,py,1,1,c);}}
    g.globalAlpha=0.5;ell(g,x-capR*0.32,apexY+capH*0.5,capR*0.4,capH*0.4,'#ffffff');g.globalAlpha=1;
    for(let dx=-capR*0.92;dx<=capR*0.92;dx++)R(g,x+dx,stemTop+1,1,1,mix(P.capW,'#f0c9d4',0.3));
    const rng=mul((bx*7+9)|0);for(let s=0;s<7;s++){const ax=(rng()*2-1)*capR*0.8,ay=apexY+capH*(0.2+rng()*0.6);R(g,x+ax,ay,1,1,'#ffffff');}
  });
}
function gumdrop(g,x,baseY,r,c){
  ell(g,x,baseY-r*0.55,r,r*0.78,c);R(g,x-r,baseY-1,r*2,2,c);
  ell(g,x-r*0.3,baseY-r*0.9,r*0.45,r*0.4,mix(c,'#fff',0.5));
  g.globalAlpha=0.45;ell(g,x+r*0.35,baseY-r*0.35,r*0.5,r*0.4,mix(c,'#000',0.25));g.globalAlpha=1;
  const rng=mul((x*5)|0);for(let s=0;s<6;s++){const a=Math.PI+rng()*Math.PI;R(g,x+Math.cos(a)*r*0.85,baseY-r*0.55+Math.sin(a)*r*0.7,1,1,'#ffffff');}
}
// NEAR (front of surface => larger) --------------------------------
(function(){const g=nearC.getContext('2d');
  [[98,110,4,P.gum[2]],[105,110,5,P.gum[0]],[112,109,3.5,P.gum[4]]].forEach(d=>gumdrop(g,d[0],d[1],d[2],d[3]));
  shroom(g,116,110,1.1);shroom(g,232,108,0.92);
  [[222,110,4,P.gum[1]],[244,110,4,P.gum[3]]].forEach(d=>gumdrop(g,d[0],d[1],d[2],d[3]));
})();

// GND : grassy ground (relief-shaded) + flower clusters + candy landmarks --
function flower(g,x,y,petal,center,big){
  wrap(x,xx=>{
    R(g,xx,y-1,1,1,petal);R(g,xx,y+1,1,1,petal);R(g,xx-1,y,1,1,petal);R(g,xx+1,y,1,1,petal);
    if(big){R(g,xx-1,y-1,1,1,petal);R(g,xx+1,y-1,1,1,petal);R(g,xx-1,y+1,1,1,petal);R(g,xx+1,y+1,1,1,petal);}
    R(g,xx,y,1,1,center);
  });
}
function tuft(g,x,baseY,h){ // a few grass blades
  wrap(x,xx=>{for(let b=-1;b<=1;b++){const bh=h-Math.abs(b);if(bh<=0)continue;
    for(let y=baseY-bh;y<baseY;y++)R(g,xx+b,y,1,1, y===baseY-bh?P.gEdge:P.gHi);}});
}
(function(){const g=gndC.getContext('2d');
  const n1=vn(16,7,11),n2=vn(8,5,29),n3=vn(32,12,7);
  const hf=(x,y)=>0.5*n1(x,y)+0.32*n2(x,y)+0.18*n3(x,y);
  for(let x=0;x<W;x++){const st=surfTopY(x);
    // ragged grassy top edge (blades poke up above the contour)
    let bh=Math.round(1.0+1.0*(0.5+0.5*TS(x,13))+0.8*TS(x,29,1.2)+0.6*TS(x,7,0.3));
    bh=Math.max(1,Math.min(4,bh));const top=st-bh;
    for(let y=top;y<H;y++){
      if(y<st){R(g,x,y,1,1, y===top?P.gEdge:P.gHi);continue;} // blade tip bright, body lighter green
      const sd=(y-st)/Math.max(1,H-st);
      const depth=Math.pow(ss(0,1,sd),0.85);const con=0.4+depth*0.5; // gentle relief
      const h0=hf(x,y);const gx=hf(x+1,y)-hf(x-1,y),gy=hf(x,y+1)-hf(x,y-1);
      let light=(-(gx*0.8+gy*1.1))*con*2.6;
      if(hf(x,y-1.7)-h0>0.12) light-=0.28;            // soft drop shadow
      const base=mix(P.gFar,P.gNear,depth);
      let c;
      if(light>0.42)c=mix(base,P.gHi2,Math.min(1,(light-0.42)/0.8));
      else if(light>0.07)c=mix(base,P.gHi,(light-0.07)/0.45);
      else if(light<-0.42)c=mix(base,P.gDeep,Math.min(1,(-light-0.42)/0.9));
      else if(light<-0.07)c=mix(base,P.gSh,(-light-0.07)/0.55);
      else c=base;
      c=mix(P.gHaze,c,ss(0.0,0.16,sd));               // aerial haze on far rim only
      R(g,x,y,1,1,c);
    }
  }
  const surfY=(x,s)=>{const st=surfTopY(x);return st+(H-st)*s;};
  // flowery grass clumps in CLUSTERS (rest areas between)
  const NC=13;const ca=mul(401);
  for(let i=0;i<NC;i++){
    const ax=(i+0.5)*(W/NC)+(ca()*0.6-0.3)*(W/NC);const s=0.10+ca()*0.80;
    const scale=0.6+s*1.2;const rr=mul((ax*7+(s*97|0)+3)|0);
    const nt=1+(rr()*2|0);
    for(let k=0;k<nt;k++){const cx=ax+(rr()*2-1)*(5+s*8);tuft(g,cx,surfY(cx,s),2+Math.round(scale*2));}
    const nf=3+(rr()*4|0);
    for(let k=0;k<nf;k++){const cx=ax+(rr()*2-1)*(7+s*10);const cy=surfY(cx,s)-1+((rr()*2-1)|0);
      flower(g,Math.round(cx),Math.round(cy),P.fPetal[(rr()*P.fPetal.length)|0],P.fCenter[(rr()*P.fCenter.length)|0], s>0.45&&rr()<0.6);}
  }
  // scattered single blossoms in the rest areas (airy but flowery)
  {const sr=mul(733);for(let i=0;i<11;i++){const cx=sr()*W,s2=0.12+sr()*0.78;const cy=surfY(cx,s2);
    flower(g,Math.round(cx),Math.round(cy),P.fPetal[(sr()*P.fPetal.length)|0],P.fCenter[(sr()*P.fCenter.length)|0], false);}}
  // sparse candy landmarks lying in the grass (foreground, grouped)
  gumdrop(g,150,118,4,P.gum[3]);
  (function(x,y,col){wrap(x,xx=>{R(g,xx,y,5,3,col);R(g,xx,y,5,1,mix(col,'#fff',0.5));
    R(g,xx-2,y,1,3,col);R(g,xx-1,y-1,1,1,col);R(g,xx-1,y+3,1,1,col);
    R(g,xx+5,y,1,3,col);R(g,xx+6,y-1,1,1,col);R(g,xx+6,y+3,1,1,col);});})(176,116,P.gum[0]);
})();

// ---------- compose ----------
const spd={sky:.05,far:.16,mid:.42,near:.66,gnd:1.0};
function layd(g,cv,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(cv,-o,0);g.drawImage(cv,W-o,0);}
const main=document.getElementById('main'),mg=main.getContext('2d');
const strip=document.getElementById('strip'),sg=strip.getContext('2d');
const show={sky:0,far:1,mid:1,near:1,gnd:1};
const motes=[];{const r=mul(99);for(let i=0;i<14;i++)motes.push({x:r()*W,y:48+r()*46,ph:r()*6.28,sp:6+r()*7,dr:r()*0.6+0.2,sz:r()<0.4?2:1,hue:['#ffffff','#ffd9ec','#d8f4ff'][(r()*3)|0]});}
function compose(t){
  mg.clearRect(0,0,W,H);const cam=window.__CAM;
  if(show.sky)layd(mg,skyC,cam*spd.sky);
  if(show.far)layd(mg,farC,cam*spd.far);
  if(show.mid)layd(mg,midC,cam*spd.mid);
  if(show.near)layd(mg,nearC,cam*spd.near);
  motes.forEach(m=>{const yy=m.y-((t*m.sp+m.ph*9)%64);const ay=((yy%H)+H)%H;
    const xx=((m.x-cam*spd.mid+Math.sin(t*m.dr+m.ph)*4)%W+W)%W;
    mg.globalAlpha=Math.max(0,0.35+0.4*Math.sin(t*2.2+m.ph));R(mg,xx,ay,m.sz,m.sz,m.hue);});mg.globalAlpha=1;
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
