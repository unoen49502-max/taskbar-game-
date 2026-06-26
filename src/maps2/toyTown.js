window.__MAP_toyTown = function(document, window, requestAnimationFrame){

const W=256,H=128;
const hx=h=>{if(h.length===4)h='#'+h[1]+h[1]+h[2]+h[2]+h[3]+h[3];return [parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];};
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

// ---------- palette ----------
const P={
  sTop:'#a7d6ef', sMid:'#d2ecf6', sHor:'#ffe7c6',
  bRed:'#ff9a8c', bBlue:'#8cc4ff', bYel:'#ffe08c', bGrn:'#a8e88c', bPnk:'#ffabd8', bPur:'#c4a8ff', bTeal:'#8ce0d0',
  rMag:'#ff7ab0', rTeal:'#5ec8c0', rOrg:'#ffb060', rBlue:'#6ba8e0', rGrn:'#7fd07a', rPur:'#a87fd8',
  outline:'#5b4664', glass:'#cdeeff', wood:'#e8c48c', woodD:'#c89a5c', woodHi:'#f6dcb0',
  street:'#b3a4c6', streetD:'#9a8ab0', streetL:'#ccbedd', cobble:'#a292ba', cobbleD:'#8a7aa6',
  rdFar:'#cdc1b2', rdNear:'#b3a48e', cbTop:'#dccdba', cbBot:'#9c8b76', mortar:'#7c6c5a', rdMid:'#c2b29c',
  haze:'#dbe3ec', grout:'#615648', groutD:'#3f352c', st1:'#d0c9bf', st2:'#bbb2a6', st3:'#c7beb1', st4:'#d8d1c6', st5:'#b2a899',
  flag:['#ff8a9e','#8cc4ff','#ffe08c','#a8e88c','#c4a8ff'],
  lamp:'#fff0b0', lampGlow:'#ffe066', pole:'#7a6a5a', poleHi:'#9a8a76',
  bal:['#ff8aa8','#8cd0ff','#ffd86a'],
};
const bodyCols=[P.bRed,P.bBlue,P.bYel,P.bGrn,P.bPnk,P.bPur,P.bTeal];
const roofCols=[P.rMag,P.rTeal,P.rOrg,P.rBlue,P.rGrn,P.rPur];
const STREET=107;

const backC=mk(), farC=mk(), midC=mk(), nearC=mk(), gndC=mk();

// ---- toy building helpers ----
function blockRect(g,x,y,w,h,col,outl){outl=outl||P.outline;
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){let c=col;
    if(xx<1||yy<1)c=mix(col,'#ffffff',0.4); else if(xx>w-2||yy>h-2)c=mix(col,'#000000',0.16);
    R(g,x+xx,y+yy,1,1,c);}
  for(let xx=-1;xx<=w;xx++){R(g,x+xx,y-1,1,1,outl);R(g,x+xx,y+h,1,1,outl);}
  for(let yy=-1;yy<=h;yy++){R(g,x-1,y+yy,1,1,outl);R(g,x+w,y+yy,1,1,outl);}
}
function toyWindow(g,x,y,s){
  R(g,x,y,s,s,P.glass);R(g,x,y,s,1,mix(P.glass,'#fff',0.6));
  for(let i=-1;i<=s;i++){R(g,x+i,y-1,1,1,P.outline);R(g,x+i,y+s,1,1,P.outline);R(g,x-1,y+i,1,1,P.outline);R(g,x+s,y+i,1,1,P.outline);}
  R(g,x+((s/2)|0),y,1,s,P.outline);R(g,x,y+((s/2)|0),s,1,P.outline);
}
function roofTri(g,cx,baseY,w,h,col){
  for(let i=0;i<=h;i++){const ww=Math.round(w*(i/h));const yy=baseY-h+i;
    for(let dx=-ww;dx<=ww;dx++){let c= dx<-ww*0.3?mix(col,'#fff',0.3):dx>ww*0.45?mix(col,'#000',0.14):col;R(g,cx+dx,yy,1,1,c);}
    R(g,cx-ww-1,yy,1,1,P.outline);R(g,cx+ww+1,yy,1,1,P.outline);}
  R(g,cx,baseY-h-1,1,1,P.outline);
}
function roofRound(g,cx,baseY,w,h,col){
  for(let i=0;i<=h;i++){const t=i/h;const ww=Math.round(w*Math.sqrt(Math.max(0,1-(1-t)*(1-t))));const yy=baseY-h+i;
    for(let dx=-ww;dx<=ww;dx++){let c= dx<-ww*0.3?mix(col,'#fff',0.3):dx>ww*0.45?mix(col,'#000',0.14):col;R(g,cx+dx,yy,1,1,c);}
    R(g,cx-ww-1,yy,1,1,P.outline);R(g,cx+ww+1,yy,1,1,P.outline);}
}
function toyWindowC(g,x,y,s,glass,outl){
  R(g,x,y,s,s,glass);R(g,x,y,s,1,mix(glass,'#fff',0.6));
  for(let i=-1;i<=s;i++){R(g,x+i,y-1,1,1,outl);R(g,x+i,y+s,1,1,outl);R(g,x-1,y+i,1,1,outl);R(g,x+s,y+i,1,1,outl);}
  R(g,x+((s/2)|0),y,1,s,outl);R(g,x,y+((s/2)|0),s,1,outl);
}
function roofTriC(g,cx,baseY,w,h,col,outl){
  for(let i=0;i<=h;i++){const ww=Math.round(w*(i/h));const yy=baseY-h+i;
    for(let dx=-ww;dx<=ww;dx++){let c= dx<-ww*0.3?mix(col,'#fff',0.3):dx>ww*0.45?mix(col,'#000',0.14):col;R(g,cx+dx,yy,1,1,c);}
    R(g,cx-ww-1,yy,1,1,outl);R(g,cx+ww+1,yy,1,1,outl);}
  R(g,cx,baseY-h-1,1,1,outl);
}
function roofRoundC(g,cx,baseY,w,h,col,outl){
  for(let i=0;i<=h;i++){const t=i/h;const ww=Math.round(w*Math.sqrt(Math.max(0,1-(1-t)*(1-t))));const yy=baseY-h+i;
    for(let dx=-ww;dx<=ww;dx++){let c= dx<-ww*0.3?mix(col,'#fff',0.3):dx>ww*0.45?mix(col,'#000',0.14):col;R(g,cx+dx,yy,1,1,c);}
    R(g,cx-ww-1,yy,1,1,outl);R(g,cx+ww+1,yy,1,1,outl);}
}
function building(g,x,baseY,w,seed,haze){
  const rr=mul(seed);haze=haze||0;const hz=c=>haze?mix(c,P.haze,haze):c;
  const bodyH=Math.round(15+rr()*15);
  let col=bodyCols[(rr()*bodyCols.length)|0], rcol=roofCols[(rr()*roofCols.length)|0];
  const OL=hz(P.outline), GL=hz(P.glass), WD=hz(mix(P.wood,col,0.15));
  const bx=Math.round(x-w/2);
  blockRect(g,bx,baseY-bodyH,w,bodyH,hz(col),OL);
  // door
  const dw=Math.max(4,(w*0.24)|0),dh=Math.max(6,(bodyH*0.45)|0);
  blockRect(g,Math.round(x-dw/2),baseY-dh,dw,dh,WD,OL);
  R(g,Math.round(x-dw/2)+dw-2,baseY-((dh/2)|0),1,1,OL);
  // windows
  const ncol=Math.max(1,(w/9)|0);const wy=baseY-bodyH+3;const rows=bodyH>24?2:1;
  for(let r=0;r<rows;r++)for(let c=0;c<ncol;c++){const wx=Math.round(bx+4+c*((w-6)/ncol));
    if(r===rows-1 && Math.abs(wx+2-x)<dw/2+2) continue;
    toyWindowC(g,wx,wy+r*8,4,GL,OL);}
  // roof
  if(rr()<0.55) roofTriC(g,x,baseY-bodyH,Math.round(w/2+2),Math.round(8+rr()*5),hz(rcol),OL);
  else roofRoundC(g,x,baseY-bodyH,Math.round(w/2+1),Math.round(7+rr()*4),hz(rcol),OL);
}
function abcBlock(g,x,y,s,col,letter){
  blockRect(g,x,y,s,s,col,mix(col,'#000',0.4));
  // letter (simple bar glyph)
  R(g,x+2,y+2,s-4,1,P.outline);R(g,x+2,y+2,1,s-4,P.outline);R(g,x+2,y+((s/2)|0),s-4,1,P.outline);
}
function clockTower(g,x,baseY,seed){
  const w=20,towerH=44,topY=baseY-towerH;
  blockRect(g,x-w/2,topY+8,w,baseY-(topY+8),P.bBlue,P.outline);
  for(let by=topY+16;by<baseY-4;by+=8)R(g,x-w/2,by,w,1,mix(P.bBlue,'#000',0.12));
  // belfry
  blockRect(g,x-w/2-1,topY+1,w+2,8,P.bYel,P.outline);
  // clock face
  ell(g,x,topY+5,4,4,'#fff');for(let a=0;a<12;a++){const an=a/12*6.28;R(g,Math.round(x+Math.cos(an)*3.1),Math.round(topY+5+Math.sin(an)*3.1),1,1,P.outline);}
  R(g,x,topY+5,1,1,P.outline);R(g,x,topY+3,1,2,P.outline);R(g,x,topY+5,2,1,P.outline); // hands
  // short roof (kept inside the band)
  roofTri(g,x,topY+1,10,8,P.rMag);
}
function lamppost(g,x,baseY){wrap(x,xx=>{
  R(g,xx-1,baseY-26,2,26,P.pole);R(g,xx-1,baseY-26,1,26,P.poleHi);
  R(g,xx-3,baseY-28,6,3,P.pole);ell(g,xx,baseY-29,3,3,P.lamp);R(g,xx,baseY-29,1,1,'#fff');
  R(g,xx-2,baseY,4,1,P.outline);});
}

// BACK : soft sky gradient + faint far glow (preview only) ---------
(function(){const g=backC.getContext('2d');
  const col=ty=>{const st=[[0,P.sTop],[0.55,P.sMid],[1,P.sHor]];
    for(let i=0;i<st.length-1;i++){if(ty>=st[i][0]&&ty<=st[i+1][0]){const f=(ty-st[i][0])/(st[i+1][0]-st[i][0]);return mix(st[i][1],st[i+1][1],f);}}return P.sHor;};
  for(let y=0;y<H;y++){const c0=col(y/(H-1)),c1=col((y+1)/(H-1));for(let x=0;x<W;x++)dp(g,x,y,c0,c1,0.5);}
  g.globalAlpha=0.5;ell(g,210,40,20,20,'#fff7e0');g.globalAlpha=1; // soft sun glow
  // deepest distant rooftops (heavy aerial haze) -> grounds the depth
  let x=2,i=0;while(x<W+8){const w=10+(i%3)*4;building(g,x,STREET,w,5000+i*53,0.7);x+=w+5;i++;}
})();

// FAR : distant hazed rooftops -------------------------------------
(function(){const g=farC.getContext('2d');
  // back row of houses, grounded at the road line behind the front row (no floating)
  let x=8;let i=0;while(x<W+10){const w=13+(i%3)*5;building(g,x,STREET,w,1000+i*37,0.5);x+=w+7;i++;}
})();

// MID : main toy buildings + clock tower + lampposts ---------------
(function(){const g=midC.getContext('2d');
  const defs=[[28,30,11],[64,26,23],[100,30,57],[150,30,91],[190,28,131],[226,30,177]];
  defs.forEach(d=>{ if(Math.abs(d[0]-128)<20) return; building(g,d[0],STREET,d[1],d[2]); });
  clockTower(g,128,STREET,5);
  [10,90,176,250].forEach(lx=>lamppost(g,lx,STREET));
})();

// NEAR : a big foreground building + ABC block stack ----------------
(function(){const g=nearC.getContext('2d');
  building(g,238,STREET+3,34,303);
})();

// GND : cobblestone street + foreground toys -----------------------
(function(){const g=gndC.getContext('2d');
  // ---- quality paved road: setts in running bond, perspective, top-lit + side face on dark grout ----
  const stoneTones=[P.st1,P.st2,P.st3,P.st4,P.st5];
  for(let yy=STREET;yy<H;yy++){const d=(yy-STREET)/(H-STREET);R(g,0,yy,W,1,mix(P.groutD,P.grout,0.35+d*0.3));} // grout base
  let ry=STREET+1, ri=0;
  while(ry<H-1){const d=(ry-STREET)/(H-STREET);
    const topH=3+Math.round(d*4), frontH=1+Math.round(d*2), cw=8+Math.round(d*9);
    const nst=Math.max(5,Math.round(W/cw)), step=W/nst, off=(ri%2)?step/2:0, sw=Math.max(3,Math.round(step)-1);
    for(let i=-1;i<=nst;i++){const cx=Math.round(off+i*step), ii=((i%nst)+nst)%nst;
      const hsh=((ii*131+ri*97)>>>0); const tone=stoneTones[hsh%stoneTones.length];
      const vj=(((hsh>>3)%7)/7-0.4)*0.16;                 // per-stone value jitter
      const base=mix(tone, vj<0?'#000':'#fff', Math.abs(vj));
      // top face: vertical top-light + tiny side darkening at far edge
      for(let yy=0;yy<topH;yy++)for(let xx=0;xx<sw;xx++){
        let c=mix(mix(base,'#fff',0.16-yy/topH*0.16), P.groutD, (xx>sw-2?0.25:0)); // top lighter, right edge AO
        R(g,cx+1+xx,ry+yy,1,1,c);}
      // front/side face (the visible thickness)
      for(let yy=0;yy<frontH;yy++)for(let xx=0;xx<sw;xx++)R(g,cx+1+xx,ry+topH+yy,1,1, mix(base,P.groutD,0.55+yy/Math.max(1,frontH)*0.35));
      // crisp top highlight edge + grout AO at left
      for(let xx=0;xx<sw;xx++)R(g,cx+1+xx,ry,1,1,mix(base,'#fff',0.34));
      R(g,cx,ry,1,topH+frontH,mix(P.groutD,'#000',0.15));   // left grout shadow
    }
    ri++; ry+=topH+frontH+1;
  }
  // gentle low-frequency wear (natural light/dark patches)
  for(let x=0;x<W;x++)for(let y=STREET;y<H;y++){const n=Math.sin(x*0.05+y*0.11)*Math.sin(x*0.027-y*0.06);
    if(n>0.62){g.globalAlpha=0.08;R(g,x,y,1,1,'#fff');g.globalAlpha=1;} else if(n<-0.66){g.globalAlpha=0.07;R(g,x,y,1,1,'#000');g.globalAlpha=1;}}
  R(g,0,STREET-1,W,1,mix(P.groutD,'#000',0.12)); // curb shadow
  // foreground toys
  // ABC block stack
  abcBlock(g,40,H-9,8,P.bRed);abcBlock(g,40,H-17,8,P.bBlue);abcBlock(g,49,H-9,8,P.bYel);
  // ball
  ell(g,150,H-5,5,5,P.bal[0]);ell(g,148.5,H-6.5,2.2,2.2,mix(P.bal[0],'#fff',0.5));
  for(let a=0;a<6;a++){const an=a/6*6.28;R(g,Math.round(150+Math.cos(an)*4),Math.round(H-5+Math.sin(an)*4),1,1,mix(P.bal[0],'#000',0.2));}
  // spinning top (base; spins in compose) handled in compose at x=200
  // a couple loose blocks
  abcBlock(g,118,H-7,7,P.bGrn);abcBlock(g,176,H-7,7,P.bPnk);
})();

// ---------- compose ----------
const spd={back:.08,far:.2,mid:.45,near:.7,gnd:1.0};
function layd(g,cv,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(cv,-o,0);g.drawImage(cv,W-o,0);}
const main=document.getElementById('main'),mg=main.getContext('2d');
const strip=document.getElementById('strip'),sg=strip.getContext('2d');
const show={back:0,far:1,mid:1,near:1,gnd:1};
// bunting strung between anchors (mid layer), pennants wave in compose
const buntAnchors=[[10,STREET-26],[90,STREET-26],[176,STREET-26],[250,STREET-26]];
function bunting(t,cam){const sp=spd.mid;
  for(let s=0;s<buntAnchors.length-1;s++){const ax=buntAnchors[s][0],bx=buntAnchors[s+1][0];
    const sx=ax-cam*sp, ex=bx-cam*sp;const n=Math.round((bx-ax)/9);
    for(let i=0;i<=n;i++){const f=i/n;const px=sx+(ex-sx)*f;
      const sag=Math.sin(f*Math.PI)*6;const py=buntAnchors[s][1]+sag+Math.sin(t*2+i*0.6)*0.8;
      const sxw=((px%W)+W)%W;
      // string
      R(mg,sxw,Math.round(py),1,1,P.outline);
      // pennant
      if(i<n){const col=P.flag[i%P.flag.length];const wob=Math.sin(t*3+i)*0.7;
        for(let k=0;k<5;k++){const ww=2-Math.floor(k/1.5);for(let dx=-ww;dx<=ww;dx++)R(mg,((px+4.5+dx)%W+W)%W,Math.round(py+1+k+wob),1,1, k<1?mix(col,'#fff',0.3):col);}}
    }}
}
function pinwheel(t,sx,sy){
  R(mg,Math.round(sx),Math.round(sy),1,8,P.pole);R(mg,Math.round(sx)-1,Math.round(sy),1,8,P.poleHi); // pole
  const sp=t*3.2;
  for(let a=0;a<4;a++){const an=sp+a*1.5708;const col=P.flag[a%4];
    for(let r=1;r<=4;r++){const wd=r*0.55;const bx=sx+Math.cos(an)*r,by=sy+Math.sin(an)*r;const pa=an+1.25;
      for(let s=0;s<=wd;s++)R(mg,Math.round(bx+Math.cos(pa)*s),Math.round(by+Math.sin(pa)*s),1,1, r>=4?mix(col,'#fff',0.35):col);}}
  R(mg,Math.round(sx),Math.round(sy),1,1,'#fff');
}
function spinTop(t,sx,sy){const w=2+Math.sin(t*6)*0.6;
  for(let i=0;i<6;i++){const yy=sy-7+i;const ww=Math.max(0.5,w* (1-Math.abs(i-2)/4));
    const col=[P.bal[0],P.bal[1],P.bal[2]][(i+ (t*4|0))%3];
    for(let dx=-ww;dx<=ww;dx++)R(mg,Math.round(sx+dx),yy,1,1, i<5?col:P.outline);}
  R(mg,Math.round(sx),sy,1,2,P.outline); // tip
}
let balloon={x:70,y:64,seed:1};
function compose(t){
  mg.clearRect(0,0,W,H);const cam=window.__CAM;
  if(show.back)layd(mg,backC,cam*spd.back);
  if(show.far)layd(mg,farC,cam*spd.far);
  if(show.mid)layd(mg,midC,cam*spd.mid);
  // bunting + pinwheels (mid-anchored)
  if(show.mid){bunting(t,cam);
    [[64,STREET-40],[226,STREET-42]].forEach((p)=>pinwheel(t,((p[0]-cam*spd.mid)%W+W)%W,p[1]));
  }
  if(show.near)layd(mg,nearC,cam*spd.near);
  if(show.gnd)layd(mg,gndC,cam*spd.gnd);
  // foreground spinning top (gnd-anchored)
  if(show.gnd)spinTop(t,((200-cam*spd.gnd)%W+W)%W,H-3);
  // floating balloon (slow parallax, gentle bob)
  const bx=((balloon.x-cam*spd.far)%W+W)%W, by=balloon.y+Math.sin(t*1.2)*3;
  ell(mg,bx,by,4,5,P.bal[2]);ell(mg,bx-1.2,by-1.6,1.6,2,mix(P.bal[2],'#fff',0.5));R(mg,Math.round(bx),Math.round(by+5),1,4,P.outline);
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
