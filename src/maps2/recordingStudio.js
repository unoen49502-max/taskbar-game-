window.__MAP_recordingStudio = function(document, window, requestAnimationFrame){
const W=256,H=128;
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
function ring(g,cx,cy,r,c){for(let a=0;a<48;a++){const an=a/48*6.283;R(g,Math.round(cx+Math.cos(an)*r),Math.round(cy+Math.sin(an)*r),1,1,c);}}
const ss=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function mul(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,fn)=>{x=((x%W)+W)%W;fn(x-W);fn(x);fn(x+W);};

/* ---------- palette ---------- */
const P={
  wall:'#2b2732', wallHi:'#3c3744', wallSh:'#1b1822', wallWarm:'#352c31',
  foam:'#2c2832', foamHi:'#433d46', foamSh:'#191620', foamRed:'#46232e', foamRedHi:'#642f3a',
  wood:'#5a4632', woodHi:'#806042', woodSh:'#382a1e',
  panel:'#33333e', panelHi:'#50505e', panelSh:'#1d1d26', panelEdge:'#101018',
  faderCap:'#d4d4dc', faderCap2:'#969cac', track:'#131318',
  knob:'#22222a', knobHi:'#48485a', knobMark:'#d0bb8a',
  screen:'#123040', screenHi:'#2f6a7e', wave:'#5ad6c8', waveDim:'#2b8076', screenScan:'#0c2230',
  ledG:'#54e87c', ledA:'#ecc850', ledR:'#ff5a48', ledOff:'#252530',
  rec:'#ff3a3a', recGlow:'#b02424', recOff:'#3a1820',
  glass:'#24303c', glassHi:'#5e7688', glassEdge:'#0e141a', glassDk:'#161e26',
  mic:'#2a2a34', micHi:'#58586c', micMesh:'#42424e', pop:'#1b1b24',
  speaker:'#181820', speakerHi:'#34343f', cone:'#2c2c36', coneHi:'#52525e', tweeter:'#70707e',
  warm:'#ffcf9e', warmGlow:'#6a4a2e',
  cable:'#15151b', stand:'#3a3a44', plant:'#3a6a4a', plantHi:'#5fa066', pot:'#5a4632',
  floorL:'#3a2d20', floorD:'#221a12', floorLine:'#150f0a', floorHi:'#4c3a28',
  gold:'#c8a24c', goldHi:'#eccb78', frame:'#241d14'
};

/* layout */
const MB_TOP=84, SURF_TOP=96, BOT=128;
const METERS=[], CHLED=[], RACKLED=[];

/* ================= SKY : ambient room fill (droppable; far carries the wall) ================= */
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  for(let y=0;y<H;y++){ let c=mix(P.wallSh,P.wall,ss(0,H,y)); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.wallWarm,0.2),0.5); }
})();

/* ================= FAR : studio back wall — foam wedges + glass booth window + REC + framed record + clock ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  // wall base
  for(let y=0;y<H;y++){ let c=mix(P.wallHi,P.wall,ss(46,108,y)); c=mix(c,P.wallSh,ss(96,128,y)*0.6); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.wallWarm,0.18),0.5); }
  // acoustic foam wedges (tiled pyramids), with burgundy accent columns
  function foam(x0,y0,x1,y1,base){ for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const dx=((x%8))-4, dy=((y%8))-4, ax=Math.abs(dx),ay=Math.abs(dy);
    let sh; if(ax>ay) sh=dx<0?0.5:-0.42; else sh=dy<0?0.36:-0.5;
    let c= sh>0?mix(base,P.foamHi,sh):mix(base,P.foamSh,-sh);
    if((x%8===0)||(y%8===0)) c=mix(c,P.foamSh,0.4);
    R(g,x,y,1,1,c);
  } }
  foam(0,50,W,96,P.foam);
  // burgundy accent foam blocks (tile-aligned, period 128)
  for(const bx of [16,144]) foam(bx,50,bx+16,80,P.foamRed);
  for(const bx of [232,104]) foam(bx,66,bx+16,96,P.foamRed);

  // glass booth window (centre) — live room beyond: condenser mic + pop filter + foam
  (function booth(cx){ wrap(cx,x=>{ const x0=x-26,x1=x+26,y0=58,y1=84;
    R(g,x0-2,y0-2,(x1-x0)+4,(y1-y0)+4,P.wood); R(g,x0-2,y0-2,(x1-x0)+4,1,P.woodHi);              // wood frame
    R(g,x0-1,y0-1,(x1-x0)+2,1,P.glassEdge);
    for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){ let c=mix(P.glassDk,P.glass,ss(y1,y0,yy));   // glass
      if((xx-x0)+(yy-y0)*0.5 < 14) c=mix(c,P.glassHi,0.5*(1-((xx-x0)+(yy-y0)*0.5)/14));            // diagonal reflection
      R(g,xx,yy,1,1,c);}
    // foam strip inside the live room (top), dimmer
    for(let yy=y0+1;yy<y0+6;yy++)for(let xx=x0+2;xx<x1-2;xx++){ const dx=((xx%6))-3; R(g,xx,yy,1,1, mix(P.glassDk,P.foamSh,0.5+0.3*(dx<0?1:-1))); }
    // condenser mic on a small stand + pop filter, inside
    const mx=x+8, my=y1-2;
    R(g,mx,my-14,1,12,P.stand); R(g,mx-3,my,7,1,P.stand);                                          // stand
    R(g,mx-2,my-21,5,8,P.mic); R(g,mx-2,my-21,5,1,P.micHi); R(g,mx-2,my-21,1,8,P.micHi);              // mic body
    for(let k=0;k<7;k++)R(g,mx-2,my-20+k,5,1, k%2?P.micMesh:mix(P.mic,P.micHi,0.35));               // grille
    R(g,mx-6,my-18,1,8,P.pop); ell(g,mx-6,my-14,2,4,P.pop); R(g,mx-6,my-14,1,1,P.glassHi);          // pop filter
  }); })(128);

  // REC sign above the window ("● REC")
  wrap(128,x=>{ const sy=51; R(g,x-13,sy,26,6,P.recOff); R(g,x-13,sy,26,1,mix(P.recOff,P.rec,0.5)); R(g,x-13,sy,1,6,mix(P.recOff,P.rec,0.3));
    ell(g,x-9,sy+3,1.5,1.5,P.rec);
    const F={R:[[1,1,0],[1,0,1],[1,1,0],[1,0,1]],E:[[1,1,1],[1,0,0],[1,1,0],[1,1,1]],C:[[0,1,1],[1,0,0],[1,0,0],[0,1,1]]};
    let lx=x-4; for(const ch of 'REC'){ const gl=F[ch]; for(let r=0;r<4;r++)for(let cc=0;cc<3;cc++) if(gl[r][cc]) R(g,lx+cc,sy+1+r,1,1,P.rec); lx+=4; } });

  // framed gold/platinum record + wall clock (flanking features)
  wrap(60,x=>{ R(g,x-9,58,18,16,P.frame); R(g,x-8,59,16,14,P.wallSh); ell(g,x,66,7,7,P.gold); ell(g,x,66,5,5,mix(P.gold,P.frame,0.5)); ell(g,x,66,1.5,1.5,P.goldHi); R(g,x-8,59,16,1,P.goldHi); });
  wrap(196,x=>{ ring(g,x,64,7,P.panelHi); ell(g,x,64,6,6,P.panelSh); ring(g,x,64,6,P.panelEdge); R(g,x,58,1,5,P.wallHi); R(g,x,64,4,1,P.faderCap2); R(g,x,64,1,4,P.faderCap2); R(g,x,64,1,1,P.gold); }); // clock
})();

/* ================= MID : studio monitors on stands + a plant ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function monitor(cx,topY){ wrap(cx,x=>{ const w=11,h=18;
    R(g,x-w,topY,w*2,h,P.speaker); R(g,x-w,topY,w*2,1,P.speakerHi); R(g,x-w,topY,1,h,P.speakerHi); R(g,x+w-1,topY,1,h,P.panelSh);
    ell(g,x,topY+11,6,6,P.cone); ell(g,x,topY+11,5,5,P.speaker); ell(g,x,topY+11,4,4,P.cone); ell(g,x-1,topY+10,1.5,1.5,P.coneHi);  // woofer
    ell(g,x,topY+5,2.5,2.5,P.cone); ell(g,x,topY+5,1.5,1.5,P.tweeter);                                                            // tweeter
    R(g,x+w-4,topY+h-3,2,1,P.ledG);                                                                                               // power LED (baked; will glow)
    // stand
    R(g,x-1,topY+h,2,94-(topY+h),P.stand); R(g,x-5,92,10,2,P.stand); R(g,x-5,93,10,1,P.panelSh);
  }); }
  monitor(36,72); monitor(220,72);
  // a small plant (studio life) on the left
  wrap(244,x=>{ R(g,x-3,90,6,5,P.pot); R(g,x-3,90,6,1,mix(P.pot,P.woodHi,0.4));
    for(let i=0;i<6;i++){ const a=-1+i*0.4; R(g,x+Math.round(Math.cos(a)*4),90-Math.round(4+Math.abs(Math.sin(a))*4),1,5,P.plant);} ell(g,x,84,4,3,P.plant); ell(g,x-1,83,2,2,P.plantHi); });
})();

/* ================= NEAR : the mixing console — meterbridge (meters+screen) + slanted surface (faders/knobs) ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  // meterbridge raised panel
  for(let y=MB_TOP;y<SURF_TOP;y++){ let c=mix(P.panelHi,P.panel,ss(MB_TOP,SURF_TOP,y)); for(let x=0;x<W;x++) R(g,x,y,1,1,c); }
  R(g,0,MB_TOP-1,W,1,P.panelEdge); R(g,0,MB_TOP,W,1,P.panelHi);
  // central DAW screen
  (function(cx){ wrap(cx,x=>{ const x0=x-26,x1=x+26,y0=MB_TOP+2,y1=SURF_TOP-1;
    R(g,x0-1,y0-1,(x1-x0)+2,(y1-y0)+2,P.panelEdge);
    for(let yy=y0;yy<y1;yy++)for(let xx=x0;xx<x1;xx++){ R(g,xx,yy,1,1, (yy%2)?P.screen:P.screenScan);} // screen base (waveform drawn live)
    R(g,x0,y0,(x1-x0),1,P.screenHi);
  }); })(128);
  // meter ladders on the bridge (positions; bars drawn live)
  [54,68, 188,202].forEach(mx=>{ METERS.push({x:mx}); wrap(mx,x=>{ R(g,x-1,MB_TOP+1,5,SURF_TOP-MB_TOP-2,P.panelEdge);} ); });
  // small bridge knobs/buttons row
  for(let x=20;x<W;x+=8){ if(Math.abs(x-128)<30)continue; if((x>48&&x<76)||(x>182&&x<208))continue; R(g,x-1,MB_TOP+4,2,2,P.knob); R(g,x-1,MB_TOP+4,1,1,P.knobHi); }

  // mixing console with depth: tilted lit top + vertical front face, sitting on a receding studio floor
  const TOP=SURF_TOP, FRONT=114, FLOOR=120;
  for(let y=TOP;y<FRONT;y++){ const u=ss(TOP,FRONT,y); let c=mix(mix(P.panelSh,P.panel,0.45),P.panel,u); c=mix(c,P.panelHi,ss(FRONT-3,FRONT,y)*0.5); for(let x=0;x<W;x++) R(g,x,y,1,1,c); }   // tilted top (lit)
  for(let y=FRONT;y<FLOOR;y++){ const u=ss(FRONT,FLOOR,y); let c=mix(P.panelSh,P.panelEdge,u); for(let x=0;x<W;x++) R(g,x,y,1,1,c); }                                                        // front face (dark)
  R(g,0,FRONT-1,W,1,P.panelHi); R(g,0,FRONT,W,1,mix(P.faderCap2,P.panelHi,0.3)); R(g,0,FRONT+1,W,1,P.panelEdge);                                                                            // bright near edge (lip)
  for(let x=0;x<W;x++) R(g,x,FRONT+3,1,1,mix(P.wood,P.woodSh,bay(x,0)*0.7)); R(g,0,FRONT+3,W,1,P.woodHi);                                                                                   // wood trim
  for(let bx=24;bx<W;bx+=64){ wrap(bx,x=>{ for(let i=0;i<6;i++)R(g,x-5+i*2,FRONT+5,1,1,P.panelEdge);} ); }                                                                                  // vents
  // ---- studio floor in front of the desk (perspective floorboards) ----
  for(let y=FLOOR;y<BOT;y++){ const d=ss(FLOOR,BOT,y); for(let x=0;x<W;x++){ let c=mix(P.floorD,P.floorL,d*0.85);
    if(((x+ (y*2))%16)<1) c=mix(c,P.floorHi,0.25); dp(g,x,y,c,mix(c,P.floorLine,0.4),0.5); } }
  // board grooves: closer near the desk (far), wider toward the viewer (perspective)
  [FLOOR+2,FLOOR+4,FLOOR+7].forEach(by=>{ for(let x=0;x<W;x++) R(g,x,by,1,1,P.floorLine); for(let x=0;x<W;x++)R(g,x,by-1,1,1,mix(P.floorHi,P.floorL,0.5)); });
  // staggered plank seams (period 32)
  [FLOOR,FLOOR+2,FLOOR+4,FLOOR+7].forEach((by,bi)=>{ for(let x=(bi%2?16:0); x<W; x+=32) R(g,x,by,1,3,P.floorLine); });
  // desk contact shadow on the floor
  g.globalAlpha=0.45; R(g,0,FLOOR,W,2,'#000'); g.globalAlpha=0.2; R(g,0,FLOOR+2,W,1,'#000'); g.globalAlpha=1;
  // a coiled XLR cable + a straight run (studio detail)
  wrap(70,x=>{ ring(g,x,124,4,P.cable); ring(g,x,124,2,P.cable); R(g,x+4,124,8,1,P.cable); }); 
  wrap(196,x=>{ R(g,x-9,126,18,1,P.cable); R(g,x-9,125,1,2,P.cable); R(g,x+9,125,1,2,P.cable); });
  // channel strips on the tilted top
  const seed=mul(7);
  for(let c=0;c<16;c++){ const cx=c*16+8;
    R(g,cx-7,TOP,1,FRONT-TOP,P.panelEdge); R(g,cx+8,TOP,1,FRONT-TOP,P.panelSh);                                                                                                            // separators (top only)
    for(let k=0;k<2;k++){ const ky=TOP+3+k*4; ell(g,cx,ky,2.0,1.8,P.knob); R(g,cx-2,ky-2,1,1,P.knobHi);                                                                                    // knobs (back=small)
      const a=-2.2+seed()*4.4; R(g,Math.round(cx+Math.cos(a)*1.3),Math.round(ky+Math.sin(a)*1.3),1,1,P.knobMark); }
    CHLED.push({x:cx,base:TOP+10});
    const fy0=TOP+12, fy1=FRONT-2; R(g,cx,fy0,1,fy1-fy0,P.track); R(g,cx-1,fy0,3,1,P.panelEdge);                                                                                           // fader (front=long/large)
    const fp=fy1-2-Math.round(seed()*(fy1-fy0-4)); R(g,cx-3,fp,7,3,P.faderCap2); R(g,cx-3,fp,7,1,P.faderCap); R(g,cx-3,fp+1,7,1,P.faderCap2); }
  // a pair of headphones hanging on the right edge of the bridge
  wrap(238,x=>{ ring(g,x,MB_TOP+6,4,P.panelEdge); R(g,x-4,MB_TOP+6,2,4,P.knob); R(g,x+3,MB_TOP+6,2,4,P.knob); R(g,x-4,MB_TOP+2,8,1,P.panelHi); });
})();

/* ================= GND : floor + cables + stand/console base shadows ================= */
const gndC=mk();(function(){
  const g=gndC.getContext('2d');
  // (console covers most of the foreground; floor only peeks at the far sides bottom — keep minimal)
  // subtle floor shadow band under the console front
  for(let x=0;x<W;x++){ R(g,x,BOT-1,1,1,P.wallSh); }
  // coiled cable accent near the right monitor stand base (decor, visible above console? -> place low, mostly hidden) 
})();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.06,far:0.20,mid:0.45,near:0.78,gnd:1.0};
const SPEED=10;
const show={sky:1,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function meterLvl(t,seed){ // 0..1 bouncing audio level
  return Math.max(0, 0.55 + 0.4*Math.sin(t*6+seed) + 0.18*Math.sin(t*13+seed*2) - 0.12*Math.sin(t*3+seed));
}
function meters(g,t,cam){ // meterbridge LED ladders
  for(const m of METERS){ let sx=((m.x-cam*spd.near)%W+W)%W; const segs=11, y0=MB_TOP+2, y1=SURF_TOP-2;
    for(let ch=0;ch<2;ch++){ const lvl=Math.min(1,meterLvl(t, m.x*0.7+ch*1.7)); const lit=Math.round(lvl*segs);
      wrap(sx,X=>{ const bx=X+ch*2; for(let s=0;s<segs;s++){ const y=y1-1-Math.round(s/segs*(y1-y0-1));
        let on = s<lit; let col = s>segs-3?P.ledR : s>segs-6?P.ledA : P.ledG; R(g,bx,y,1,1, on?col:P.ledOff);
        if(on){ g.globalCompositeOperation='lighter'; g.globalAlpha=0.5; R(g,bx,y,1,1,col); g.globalCompositeOperation='source-over'; g.globalAlpha=1; } } });
    } }
}
function chleds(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const c of CHLED){ let sx=((c.x-cam*spd.near)%W+W)%W; const lvl=meterLvl(t,c.x); const col= lvl>0.85?P.ledR: lvl>0.55?P.ledA:P.ledG;
    g.globalAlpha=0.4+0.5*Math.min(1,lvl); wrap(sx,X=>{ R(g,X,c.base,1,1,col); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function waveform(g,t,cam){ // scrolling DAW waveform on the screen
  let sx=((128-cam*spd.near)%W+W)%W; const x0=-25,x1=25,cy=(MB_TOP+SURF_TOP)/2, y0=MB_TOP+3,y1=SURF_TOP-2;
  wrap(sx,X=>{ for(let i=x0;i<x1;i++){ const ph=(i+ t*22)*0.5; const amp=(2.2+1.6*Math.sin(ph*0.7))*Math.abs(Math.sin(ph)); 
      R(g,X+i,Math.round(cy-amp),1,Math.max(1,Math.round(amp*2)), P.wave); R(g,X+i,Math.round(cy-amp),1,1,mix(P.wave,'#ffffff',0.3)); }
    // playhead + transport line
    R(g,X,y0,1,y1-y0, mix(P.wave,'#ffffff',0.4)); R(g,X-25,y1-1,50,1,P.waveDim);
    g.globalCompositeOperation='lighter'; g.globalAlpha=0.10+0.05*Math.sin(t*8); R(g,X-25,y0,50,y1-y0,P.screenHi); g.globalCompositeOperation='source-over'; g.globalAlpha=1;
  });
}
function recSign(g,t,cam){ let sx=((128-cam*spd.far)%W+W)%W; const on=(Math.sin(t*3)>-0.2);
  g.globalCompositeOperation='lighter'; wrap(sx,X=>{ if(on){ g.globalAlpha=0.5; ell(g,X-9,54,2,2,P.rec); g.globalAlpha=0.22; ell(g,X,54,16,5,P.recGlow);} });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function monitorLed(g,t,cam){ g.globalCompositeOperation='lighter';
  [36,220].forEach(mx=>{ let sx=((mx-cam*spd.mid)%W+W)%W; g.globalAlpha=0.5+0.2*Math.sin(t*2+mx); wrap(sx,X=>{ R(g,X+7,72+15,2,1,P.ledG); }); });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function warmLight(g,t,cam){ g.globalCompositeOperation='lighter'; g.globalAlpha=0.05;
  for(let i=0;i<3;i++) ell(g,128,86,90-i*10,40-i*4,P.warmGlow); g.globalCompositeOperation='source-over'; g.globalAlpha=1; }

let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  if(show.far)recSign(mg,t,cam);
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  if(show.mid)monitorLed(mg,t,cam);
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  meters(mg,t,cam); chleds(mg,t,cam); waveform(mg,t,cam);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
  warmLight(mg,t,cam);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
