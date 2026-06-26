window.__MAP_streamerRoom = function(document, window, requestAnimationFrame){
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
function ring(g,cx,cy,r,c){for(let a=0;a<56;a++){const an=a/56*6.283;R(g,Math.round(cx+Math.cos(an)*r),Math.round(cy+Math.sin(an)*r),1,1,c);}}
const ss=(a,b,x)=>{let t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
function mul(s){return function(){s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const wrap=(x,fn)=>{x=((x%W)+W)%W;fn(x-W);fn(x);fn(x+W);};
function pastel(p){ p=((p%1)+1)%1; const cols=['#f4b0cf','#f0c0e0','#c4acec','#a8ccf4','#a8e6cc','#f6e69c','#f8ccaa']; const n=cols.length; const i=Math.floor(p*n), f=p*n-i; return mix(cols[i%n],cols[(i+1)%n],f); }
const HEART=[[-3,0],[-2,-1],[-1,-1],[0,0],[1,-1],[2,-1],[3,0],[3,1],[2,2],[1,3],[0,4],[-1,3],[-2,2],[-3,1]];

/* ---------- palette ---------- */
const P={
  wall:'#e6d8ee', wallHi:'#f4ecfa', wallSh:'#cdbce0', wallWarm:'#efdfe9', wallLow:'#d8c8e6',
  pink:'#f4b0cf', pinkHi:'#fcd8e8', pinkSh:'#dc8cb2', pinkDp:'#bc6a90',
  lav:'#c4acec', lavHi:'#e0d0f6', lavSh:'#a484d4',
  mint:'#a8e6cc', mintHi:'#d2f4e6', blue:'#a8ccf4', blueHi:'#d2e6fc', yellow:'#f6e69c', yellowHi:'#fcf2c8', peach:'#f8ccaa', peachHi:'#fce2cc', cream:'#f8f1e2',
  deskW:'#ece6f2', deskHi:'#fbf7fc', deskSh:'#d2cae0', deskEdge:'#b4aac6', deskFront:'#c8bedc',
  bezel:'#322c3a', bezelHi:'#524a5e', chin:'#272230', screenDk:'#16202a', brandLED:'#7af0e0',
  metal:'#bcb4cc', metalHi:'#e0d8ee', metalSh:'#8e84a4', shock:'#a89ebe', micBand:'#6a6478',
  ringL:'#fdf6ee', ringL2:'#ffe8d0',
  neonP:'#ff8ac4', neonGlowP:'#c85090', neonStar:'#f6e69c',
  plush:'#f6b8d0', plushHi:'#fde0ea', plush2:'#abd4f4', plush3:'#bce8d4', fig:'#d0b8f0', figHair:'#b890e0',
  cat:'#e8c8a0', catSh:'#c8a478', catHi:'#f4e6cc', catPink:'#f0b0b8', collar:'#f0a0b8', bell:'#f6e69c',
  rug:'#e8c0d6', rugHi:'#f4dcea', rugSh:'#c898b6', rugDot:'#fbeef5',
  cable:'#c8bad6', shelf:'#d8c0a8', shelfSh:'#b89878', keyCap:'#e6e0ee', keyShade:'#c4bcd4',
  boba:'#3a2e34', drinkP:'#f6c8d8', drinkTop:'#fce2ec', lid:'#e8e0f0',
  eveSky:'#b6c6ec', eveSky2:'#f0c4d6', moonC:'#fbf4e2', cloudC:'#f2eaf8'
};

/* layout */
const DESK_TOP=98, FRONT=114, FLOOR=120, BOT=128;
const HEX=[], FAIRY=[], KEYS=[], STREAMDECK=[], SCREENS=[];

/* ================= SKY : the backmost wall (toggle OFF -> transparent background) ================= */
const skyC=mk();(function(){
  const g=skyC.getContext('2d');
  for(let y=0;y<H;y++){ let c=mix(P.wallHi,P.wall,ss(46,90,y)); c=mix(c,P.wallLow,ss(86,98,y)*0.5); c=mix(c,P.wallSh,ss(98,128,y)*0.3); for(let x=0;x<W;x++) dp(g,x,y,c,mix(c,P.wallWarm,0.2),0.5); }
  for(let y=54;y<92;y+=8)for(let x=((y/8)&1?4:0);x<W;x+=8){ R(g,x,y,1,1,mix(P.wall,P.wallHi,0.7)); R(g,x,y+1,1,1,mix(P.wall,P.wallSh,0.3)); }   // dotted wallpaper
})();

/* ================= FAR : wall decorations only (transparent base) ================= */
const farC=mk();(function(){
  const g=farC.getContext('2d');
  // fairy/string lights — wire + little glowing bulbs in sockets
  for(let x=0;x<W;x++){ const sag=Math.round(2+1.6*Math.sin(x*0.12)); R(g,x,51+sag,1,1,mix(P.wallSh,P.cream,0.4)); }
  for(let x=6;x<W;x+=11){ const sag=Math.round(2+1.6*Math.sin(x*0.12)); const by=52+sag; FAIRY.push({x:x,y:by+1,ph:(x*0.7)%6.28}); R(g,x,by,1,1,P.metalSh); ell(g,x,by+1,1,1,mix(P.cream,'#fff',0.3)); }

  // hexagon LED panels (left) — beveled flat-top hexes (colour cycles live)
  const hexC=[[44,62],[54,68],[44,74],[64,62],[64,74],[54,56]];
  hexC.forEach((h,i)=>{ HEX.push({x:h[0],y:h[1],ph:i*1.1});
    wrap(h[0],x=>{ for(let a=0;a<6;a++){ const an=a/6*6.283+0.52; R(g,Math.round(x+Math.cos(an)*4.4),Math.round(h[1]+Math.sin(an)*4.4),1,1,P.wallSh);} ell(g,x,h[1],3,3,mix(P.wall,P.lav,0.22)); R(g,x-1,h[1]-1,1,1,P.wallHi); }); });

  // floating shelf with detailed plushies / figure / manga / trophy
  wrap(110,x=>{ R(g,x-24,80,48,2,P.shelf); R(g,x-24,80,48,1,mix(P.shelf,'#fff',0.4)); R(g,x-24,82,48,1,P.shelfSh); R(g,x-22,82,1,3,P.shelfSh); R(g,x+21,82,1,3,P.shelfSh);   // shelf + brackets
    // round plushie (face + blush + ears + belly)
    ell(g,x-16,75,4,4,P.plush); R(g,x-19,71,2,2,P.plush); R(g,x-14,71,2,2,P.plush); R(g,x-19,71,1,1,P.plushHi); R(g,x-14,71,1,1,P.plushHi);  // ears
    ell(g,x-16,75,4,4,P.plush); R(g,x-18,74,1,1,P.bezel); R(g,x-14,74,1,1,P.bezel); R(g,x-18,76,1,1,P.pinkSh); R(g,x-13,76,1,1,P.pinkSh); R(g,x-16,75,1,1,P.pinkDp); ell(g,x-16,73,2,1,P.plushHi);  // eyes/blush/nose
    // chibi figure (hair + face + dress + base)
    R(g,x-5,71,5,2,P.figHair); R(g,x-6,72,1,3,P.figHair); R(g,x,72,1,3,P.figHair); ell(g,x-3,73,2,2,P.cream); R(g,x-4,73,1,1,P.bezel); R(g,x-2,73,1,1,P.bezel);  // head
    R(g,x-4,75,5,4,P.fig); R(g,x-4,75,5,1,P.lavHi); R(g,x-4,79,5,1,P.shelfSh);   // dress + base
    // cube plushie (bear)
    R(g,x+7,73,7,7,P.plush2); R(g,x+7,73,7,1,mix(P.plush2,'#fff',0.4)); R(g,x+6,72,2,2,P.plush2); R(g,x+13,72,2,2,P.plush2); R(g,x+8,75,1,1,P.bezel); R(g,x+12,75,1,1,P.bezel); R(g,x+10,77,1,1,P.blue);
    // manga spines + trophy
    R(g,x+16,73,2,7,mix(P.mint,P.blue,0.4)); R(g,x+18,74,2,6,P.peach); R(g,x+20,75,2,5,P.lav); R(g,x+16,73,6,1,P.cream);
    R(g,x-22,76,3,4,P.yellow); R(g,x-22,74,3,2,P.yellowHi); ell(g,x-21,73,2,1,P.yellow); R(g,x-21,80,1,1,P.shelfSh);
  });

  // window — cross-mullion frame, evening sky + crescent moon + cloud, pleated pastel curtains
  wrap(176,x=>{ const x0=x-15,x1=x+15,y0=55,y1=83;
    for(let yy=y0;yy<y1;yy++){ let c=mix(P.eveSky,P.eveSky2,ss(y0,y1,yy)); for(let xx=x0;xx<x1;xx++) dp(g,xx,yy,c,mix(c,'#fff',0.12),0.5);} 
    ell(g,x+7,y0+6,3,3,P.moonC); ell(g,x+8,y0+5,2,2,mix(P.eveSky,'#fff',0.25));        // crescent moon
    ell(g,x-6,y0+15,4,2,P.cloudC); ell(g,x-3,y0+14,3,2,P.cloudC);                       // cloud
    R(g,x+2,y0+3,1,1,'#fff'); R(g,x-9,y0+5,1,1,'#fff'); R(g,x-4,y0+9,1,1,'#fff');       // stars
    R(g,x0-2,y0-2,(x1-x0)+4,1,P.deskHi); R(g,x0-2,y0-2,(x1-x0)+4,2,P.deskSh); R(g,x0-2,y1,(x1-x0)+4,2,P.deskSh); R(g,x0-2,y0-2,2,(y1-y0)+4,P.deskSh); R(g,x1,y0-2,2,(y1-y0)+4,P.deskSh);
    R(g,x-1,y0,2,(y1-y0),P.deskSh); R(g,x0,y0+13,(x1-x0),2,P.deskSh);                    // mullions
    R(g,x0-5,y0-3,(x1-x0)+10,2,P.shelfSh);                                              // curtain rod
    for(let yy=y0-1;yy<y1+2;yy++){ for(let k=0;k<5;k++) R(g,x0-5+k,yy,1,1,(k%2)?P.pink:P.pinkSh); for(let k=0;k<5;k++) R(g,x1+k,yy,1,1,(k%2)?P.pinkSh:P.pink);} 
    R(g,x0-5,y0-1,5,1,P.pinkHi); R(g,x1,y0-1,5,1,P.pinkHi); R(g,x0-5,y0+18,5,1,P.pinkDp); R(g,x1,y0+18,5,1,P.pinkDp);   // pleat shadow
  });

  // framed pastel landscape painting (calming scenery)
  wrap(148,x=>{ const x0=x-8,x1=x+8,y0=54,y1=77;
    R(g,x-9,53,18,25,P.shelfSh); R(g,x-9,53,18,1,mix(P.shelf,'#fff',0.4)); R(g,x-9,77,18,1,P.shelfSh);                 // frame
    for(let yy=y0;yy<y0+14;yy++){ let c=mix(P.peachHi,P.blueHi,ss(y0,y0+14,yy)); for(let xx=x0;xx<x1;xx++) dp(g,xx,yy,c,mix(c,'#fff',0.12),0.5);} // sunset sky
    ell(g,x+3,y0+4,3,3,mix(P.cream,P.yellowHi,0.4)); ell(g,x+3,y0+4,2,2,mix(P.yellowHi,'#fff',0.4));                   // soft sun
    ell(g,x-4,y0+3,3,1,P.cream); ell(g,x-2,y0+2,2,1,P.cream); ell(g,x+6,y0+8,2,1,P.cream);                            // clouds
    for(let xx=x0;xx<x1;xx++){ const h1=y0+13+Math.round(1.5*Math.sin((xx-x0)*0.5)); for(let yy=h1;yy<y1;yy++) R(g,xx,yy,1,1,mix(P.mint,P.blue,0.3)); R(g,xx,h1,1,1,mix(P.mint,'#fff',0.3)); }  // far hill
    for(let xx=x0;xx<x1;xx++){ const h2=y0+17+Math.round(1.5*Math.cos((xx-x0)*0.45)); for(let yy=h2;yy<y1;yy++) R(g,xx,yy,1,1,P.mint); R(g,xx,h2,1,1,mix(P.mint,'#fff',0.4)); }                 // near hill
    R(g,x-3,y0+19,1,3,mix(P.mint,P.shelfSh,0.5)); ell(g,x-3,y0+17,2,2,mix(P.mint,P.blue,0.4)); });                    // little tree

  // polaroids + washi tape
  wrap(204,x=>{ const ph=[[-4,56,'a'],[5,61,'b'],[-2,69,'c']]; for(const[px,py,k] of ph){ R(g,x+px-4,py-4,9,11,P.cream); R(g,x+px-4,py-4,9,8, k==='a'?mix(P.blue,P.mint,0.4):k==='b'?mix(P.pink,P.peach,0.4):mix(P.lav,P.blue,0.4)); ell(g,x+px,py-1,2,1,mix(P.cream,'#fff',0.3)); R(g,x+px-5,py-5,5,2,mix(P.pink,P.yellow,0.5)); R(g,x+px+1,py-5,3,2,mix(P.mint,P.blue,0.5)); } });

  // cute cat-eared wall clock
  wrap(238,x=>{ R(g,x-5,53,2,2,P.pink); R(g,x+3,53,2,2,P.pink); ell(g,x,60,7,7,P.cream); ring(g,x,60,7,P.pinkSh); ring(g,x,60,6,P.pink);
    for(let a=0;a<12;a++){ const an=a/12*6.283; R(g,Math.round(x+Math.cos(an)*5),Math.round(60+Math.sin(an)*5),1,1, a%3===0?P.pinkDp:P.pinkSh);} 
    R(g,x,57,1,4,P.pinkDp); R(g,x,60,3,1,P.pinkDp); R(g,x,60,1,1,P.pinkDp); });

  // neon heart (+ star) — bake dim tube; glows live
  wrap(220,x=>{ for(const[a,b] of HEART) R(g,x+a,66+b,1,1,mix(P.neonP,P.wall,0.25)); R(g,x+7,61,1,1,mix(P.neonStar,P.wall,0.3)); R(g,x+6,62,3,1,mix(P.neonStar,P.wall,0.3)); R(g,x+7,60,1,3,mix(P.neonStar,P.wall,0.3)); });

  // RGB strip faint base behind monitors
  for(let x=0;x<W;x++) R(g,x,92,1,2,mix(P.wallLow,P.lav,0.3));
})();

/* ================= MID : monitors + ring light + boom mic + headphones ================= */
const midC=mk();(function(){
  const g=midC.getContext('2d');
  function monitor(cx,topY,w,h,kind){ wrap(cx,x=>{
    R(g,x-w-1,topY-1,w*2+2,h+5,P.bezel); R(g,x-w-1,topY-1,w*2+2,1,P.bezelHi); R(g,x-w-1,topY-1,1,h+4,P.bezelHi); R(g,x+w,topY-1,1,h+4,P.chin);
    for(let yy=topY;yy<topY+h;yy++)for(let xx=x-w;xx<x+w;xx++) R(g,xx,yy,1,1,P.screenDk);
    R(g,x-w,topY,w*2,1,mix(P.screenDk,'#fff',0.10));                                      // top sheen
    ell(g,x,topY+h+2,1,1,P.brandLED);                                                     // chin LED
    R(g,x-1,topY+h+5,2,95-(topY+h+5),P.metalSh); R(g,x-2,topY+h+5,1,95-(topY+h+5),P.metal);  // neck
    R(g,x-6,95,12,1,P.metalHi); R(g,x-7,96,14,1,P.metal); R(g,x-7,97,14,1,P.metalSh);     // base
    SCREENS.push({x:cx,x0:-w,x1:w,y0:topY,y1:topY+h,kind});
  }); }
  monitor(96,62,26,25,'game'); monitor(150,66,16,21,'chat');

  // ring light + webcam (double rim, detailed lens)
  wrap(128,x=>{ ring(g,x,60,9,P.metalSh); ring(g,x,60,8,P.ringL); ring(g,x,60,7,mix(P.ringL,P.ringL2,0.4)); ring(g,x,60,6,P.metalHi);
    ell(g,x,60,3,3,P.bezel); ell(g,x,60,2,2,P.bezelHi); ell(g,x,60,1.5,1.5,P.screenDk); R(g,x,60,1,1,P.blue); R(g,x-1,59,1,1,mix(P.blue,'#fff',0.5)); R(g,x+2,57,1,1,P.brandLED);
    R(g,x-1,69,2,26,P.metalSh); R(g,x-2,69,1,26,P.metal); R(g,x-5,95,10,1,P.metal); R(g,x-6,96,12,1,P.metalSh); });

  // boom-arm condenser mic (articulated arm + shock mount + mesh + pop filter)
  wrap(54,x=>{ R(g,x-10,52,2,5,P.metalSh); R(g,x-10,55,1,2,P.metalHi);
    R(g,x-9,55,12,1,P.metal); R(g,x-9,56,12,1,P.metalSh); ell(g,x+2,56,1.5,1.5,P.shock);
    R(g,x+2,57,1,9,P.metal); R(g,x+1,57,1,9,P.metalSh);
    ring(g,x+2,72,5,P.shock); R(g,x-1,68,6,11,P.bezel); R(g,x-1,68,6,1,P.bezelHi); R(g,x-1,68,1,11,P.bezelHi);
    for(let k=0;k<8;k++)R(g,x-1,69+k,6,1, k%2?P.micBand:mix(P.bezel,P.metalHi,0.25)); R(g,x-1,77,6,1,P.micBand);
    R(g,x-5,71,2,1,P.metalSh); for(let yy=70;yy<79;yy++)R(g,x-6,yy,1,1, yy%2?mix(P.shock,'#000',0.18):P.shock); });

  // headphones on a hook stand (headband arc + cushioned earcups)
  wrap(214,x=>{ R(g,x-1,80,2,15,P.metalSh); R(g,x-2,80,1,15,P.metal); R(g,x-5,95,10,1,P.metal); R(g,x-6,96,12,1,P.metalSh); R(g,x-1,78,2,2,P.metal);
    for(let a=20;a<=160;a+=7){ const an=a/180*Math.PI; R(g,Math.round(x-Math.cos(an)*6),Math.round(74-Math.sin(an)*5),1,1,P.bezel);} R(g,x-1,69,2,1,mix(P.pink,P.bezel,0.4));
    ell(g,x-6,77,2,3,P.bezel); ell(g,x-6,77,1,2,P.bezelHi); ell(g,x+6,77,2,3,P.bezel); ell(g,x+6,77,1,2,P.bezelHi); });
})();

/* ================= NEAR : desk (depth) + detailed peripherals ================= */
const nearC=mk();(function(){
  const g=nearC.getContext('2d');
  for(let y=DESK_TOP;y<FRONT;y++){ const u=ss(DESK_TOP,FRONT,y); let c=mix(mix(P.deskSh,P.deskW,0.5),P.deskW,u); c=mix(c,P.deskHi,ss(FRONT-3,FRONT,y)*0.5); for(let x=0;x<W;x++) R(g,x,y,1,1,c); }
  for(let y=FRONT;y<FLOOR;y++){ const u=ss(FRONT,FLOOR,y); let c=mix(P.deskFront,P.deskEdge,u); for(let x=0;x<W;x++) R(g,x,y,1,1,c); }
  R(g,0,FRONT-1,W,1,P.deskHi); R(g,0,FRONT,W,1,P.deskHi); R(g,0,FRONT+1,W,1,P.deskEdge);
  for(let y=FLOOR;y<BOT;y++){ const d=ss(FLOOR,BOT,y); for(let x=0;x<W;x++){ let c=mix(P.rugSh,P.rug,d*0.8); dp(g,x,y,c,mix(c,P.rugHi,0.25),0.5);} }
  for(let x=4;x<W;x+=8)for(let y=FLOOR+2;y<BOT;y+=4) R(g,x+((y/4)&1?4:0),y,1,1,P.rugDot);
  g.globalAlpha=0.4; R(g,0,FLOOR,W,2,P.wallSh); g.globalAlpha=1;

  // desk mat (stitched edge + star pattern + tiny cat logo)
  wrap(129,x=>{ R(g,x-40,DESK_TOP+2,80,13,mix(P.mint,P.deskW,0.4)); R(g,x-40,DESK_TOP+2,80,1,mix(P.mint,'#fff',0.4));
    R(g,x-40,DESK_TOP+2,80,1,P.pink); R(g,x-40,DESK_TOP+14,80,1,P.pinkSh); R(g,x-40,DESK_TOP+2,1,13,P.pink); R(g,x+39,DESK_TOP+2,1,13,P.pinkSh);
    for(let i=0;i<5;i++){ const sx=x-30+i*15; R(g,sx,DESK_TOP+12,1,1,P.pinkHi); R(g,sx-1,DESK_TOP+12,1,1,P.pinkHi); R(g,sx,DESK_TOP+11,1,1,P.pinkHi); R(g,sx+1,DESK_TOP+12,1,1,P.pinkHi);} });

  // mechanical keyboard (3D keycaps + spacebar + volume knob) — keys glow live
  (function(cx){ wrap(cx,x=>{ const kx0=x-26,ky0=DESK_TOP+3; R(g,kx0-2,ky0-1,56,12,P.bezel); R(g,kx0-2,ky0-1,56,1,P.bezelHi); R(g,kx0-2,ky0-1,1,12,P.bezelHi);
    for(let r=0;r<3;r++)for(let cc=0;cc<12;cc++){ const kx=kx0+cc*4+1, ky=ky0+r*3; R(g,kx,ky,3,3,P.keyCap); R(g,kx,ky,3,1,mix(P.keyCap,'#fff',0.4)); R(g,kx,ky+2,3,1,P.keyShade); KEYS.push({x:cx-26+cc*4+1,y:ky0+r*3,ph:(cc*0.5+r*0.8)}); }
    R(g,kx0+9,ky0+9,26,2,P.keyCap); R(g,kx0+9,ky0+9,26,1,mix(P.keyCap,'#fff',0.4));                  // spacebar
    ell(g,kx0+50,ky0+4,2,2,P.metal); ell(g,kx0+50,ky0+4,2,2,P.metal); R(g,kx0+50,ky0+2,1,2,P.metalHi); }); })(120);  // volume knob

  // gaming mouse on a pad
  wrap(160,x=>{ R(g,x-6,DESK_TOP+3,14,11,mix(P.lav,P.deskW,0.5)); R(g,x-6,DESK_TOP+3,14,1,P.lavHi);
    ell(g,x,DESK_TOP+8,3,5,P.keyShade); ell(g,x,DESK_TOP+8,3,5,P.keyCap); R(g,x,DESK_TOP+4,1,4,P.bezel); R(g,x,DESK_TOP+5,1,1,P.mint); R(g,x-3,DESK_TOP+8,1,2,P.lav); R(g,x-1,DESK_TOP+11,3,1,P.pink); });

  // stream deck (icon grid)
  (function(cx){ wrap(cx,x=>{ R(g,x-8,DESK_TOP+3,17,12,P.bezel); R(g,x-8,DESK_TOP+3,17,1,P.bezelHi);
    for(let r=0;r<2;r++)for(let cc=0;cc<3;cc++){ const bx=x-6+cc*5, by=DESK_TOP+4+r*5; R(g,bx,by,4,4,P.screenDk); R(g,bx,by,4,1,mix(P.screenDk,'#fff',0.15)); STREAMDECK.push({x:cx-6+cc*5,y:by,ph:(cc+r*3)*0.9}); } }); })(82);

  // bubble tea (dome lid + boba pearls + drink gradient + sticker + boba straw)
  wrap(190,x=>{ R(g,x-3,DESK_TOP+1,7,13,mix(P.cream,'#fff',0.2)); R(g,x-3,DESK_TOP+1,1,13,P.deskSh); R(g,x+3,DESK_TOP+1,1,13,P.deskSh);
    for(let yy=DESK_TOP+4;yy<DESK_TOP+14;yy++) R(g,x-2,yy,6,1, mix(P.drinkTop,P.drinkP,ss(DESK_TOP+4,DESK_TOP+14,yy)));
    for(const[a,b] of [[-2,12],[0,13],[2,12],[-1,11],[1,11]]) R(g,x+a,DESK_TOP+b,1,1,P.boba);
    ell(g,x,DESK_TOP+1,4,2,P.lid); R(g,x-4,DESK_TOP+1,8,1,mix(P.lid,'#fff',0.3)); R(g,x+1,DESK_TOP-3,1,6,P.pink); R(g,x+1,DESK_TOP-3,1,1,P.pinkHi);
    R(g,x-3,DESK_TOP+6,3,2,mix(P.mint,P.cream,0.3)); R(g,x-2,DESK_TOP+6,1,1,P.pinkDp); });   // sticker

  // potted succulent (rosette + dotted pot)
  wrap(176,x=>{ R(g,x-3,DESK_TOP+9,6,5,P.peach); R(g,x-3,DESK_TOP+9,6,1,P.peachHi); for(let i=0;i<3;i++)R(g,x-2+i*2,DESK_TOP+11,1,1,P.pink);
    for(let a=0;a<6;a++){ const an=a/6*6.283; R(g,Math.round(x+Math.cos(an)*2.5),Math.round(DESK_TOP+6+Math.sin(an)*2),1,2,P.mint);} ell(g,x,DESK_TOP+6,1.5,1.5,P.mintHi); R(g,x,DESK_TOP+3,1,2,P.mint); });

  // sleeping cat (collar + bell + markings + tucked paw + tail)
  (function(cx){ wrap(cx,x=>{ const cy=DESK_TOP+9; ell(g,x,cy,8,5,P.cat); R(g,x-8,cy-1,16,1,P.catHi);
    for(let i=-5;i<6;i+=3) R(g,x+i,cy-2,1,2,P.catSh);
    ell(g,x-6,cy-1,3,3,P.cat); R(g,x-8,cy-3,2,2,P.cat); R(g,x-5,cy-3,2,2,P.cat); R(g,x-8,cy-3,1,1,P.catPink); R(g,x-5,cy-3,1,1,P.catPink);
    R(g,x-7,cy-1,1,1,P.bezel); R(g,x-5,cy-1,1,1,P.bezel); R(g,x-6,cy,1,1,P.catPink); R(g,x-7,cy+1,3,1,P.catSh);
    R(g,x-8,cy+1,5,1,P.collar); ell(g,x-6,cy+2,1,1,P.bell);
    ell(g,x+5,cy+1,3,2,P.catSh); ell(g,x+6,cy,2,1,P.cat); ell(g,x-2,cy+3,2,1,P.catHi); }); })(214);
})();

/* ================= GND : minimal ================= */
const gndC=mk();(function(){ const g=gndC.getContext('2d'); R(g,0,BOT-1,W,1,P.rugSh); })();

/* ================= COMPOSITE + animated overlays ================= */
const main=document.getElementById('main'), mg=main.getContext('2d');
const strip=document.getElementById('strip'), sg=strip.getContext('2d');
const Lz={sky:skyC,far:farC,mid:midC,near:nearC,gnd:gndC};
const spd={sky:0.06,far:0.22,mid:0.5,near:0.82,gnd:1.0};
const SPEED=9;
const show={sky:1,far:1,mid:1,near:1,gnd:1};
function layd(g,c,off){off=((off%W)+W)%W;const o=Math.floor(off);g.drawImage(c,-o,0);g.drawImage(c,W-o,0);}

function rgbStrip(g,t,cam){ let base=cam*spd.far; g.globalCompositeOperation='lighter';
  for(let x=0;x<W;x++){ const col=pastel((x+base)*0.004+t*0.06); g.globalAlpha=0.5; R(g,x,92,1,2,col); g.globalAlpha=0.06; R(g,x,86,1,10,col); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function hexLed(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const h of HEX){ let sx=((h.x-cam*spd.far)%W+W)%W; const col=pastel(t*0.08+h.ph*0.16); const br=0.4+0.4*Math.sin(t*1.2+h.ph);
    wrap(sx,X=>{ g.globalAlpha=0.5*br; ell(g,X,h.y,3,3,col); g.globalAlpha=0.16*br; ell(g,X,h.y,6,6,col); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function fairy(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const f of FAIRY){ let sx=((f.x-cam*spd.far)%W+W)%W; const tw=0.5+0.5*Math.sin(t*2.5+f.ph); const col=pastel(f.ph*0.1+0.1);
    wrap(sx,X=>{ g.globalAlpha=0.4+0.5*tw; R(g,X,f.y,1,1,mix(col,'#fff',0.5)); g.globalAlpha=0.2*tw; ell(g,X,f.y,2,2,col); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function neon(g,t,cam){ let sx=((220-cam*spd.far)%W+W)%W; const fl=(Math.sin(t*9)>-0.85)?1:0.3; g.globalCompositeOperation='lighter';
  wrap(sx,X=>{ g.globalAlpha=0.7*fl; for(const[a,b] of HEART) R(g,X+a,66+b,1,1,P.neonP); g.globalAlpha=0.6*fl; R(g,X+7,61,1,1,P.neonStar); R(g,X+6,62,3,1,P.neonStar); R(g,X+7,60,1,3,P.neonStar); g.globalAlpha=0.2*fl; ell(g,X,67,6,6,P.neonGlowP); });
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function screens(g,t,cam){
  for(const s of SCREENS){ let sx=((s.x-cam*spd.mid)%W+W)%W;
    wrap(sx,X=>{ if(s.kind==='game'){
        for(let yy=s.y0;yy<s.y1;yy++)for(let xx=s.x0;xx<s.x1;xx++){ const u=(xx-s.x0)/(s.x1-s.x0); let c=mix(P.gameC||P.blue,P.mint,ss(0,1,u)); c=mix(c,P.screenDk,0.45); R(g,X+xx,yy,1,1,c);}
        const px=s.x0+2+((t*10)%((s.x1-s.x0)-4)); const py=(s.y0+s.y1)/2+Math.round(3*Math.sin(t*3)); ell(g,X+px,py,2,2,P.pink); ell(g,X+px,py,1,1,'#fff');
        R(g,X+s.x0+1,s.y0+1,8,3,P.pinkDp); if(Math.sin(t*3)>0)R(g,X+s.x0+2,s.y0+2,1,1,'#fff');
        R(g,X+s.x0+1,s.y1-3,s.x1-s.x0-2,2,P.screenDk); R(g,X+s.x0+1,s.y1-3,Math.round((s.x1-s.x0-2)*(0.4+0.3*Math.sin(t*0.7))),2,P.pink);
      } else {
        for(let yy=s.y0;yy<s.y1;yy++)for(let xx=s.x0;xx<s.x1;xx++) R(g,X+xx,yy,1,1,P.chat||'#dfeef9');
        R(g,X+s.x0+1,s.y0+1,s.x1-s.x0-2,2,mix(P.chat||'#dfeef9',P.blue,0.3)); R(g,X+s.x0+1,s.y0+1,Math.round((s.x1-s.x0-2)*(0.55+0.25*Math.sin(t*0.4))),2,P.pink);
        for(let r=0;r<5;r++){ const ry=s.y1-3-r*3 + Math.round((t*9)%3); if(ry<s.y0+4||ry>s.y1-2)continue; const len=4+((r*7+ (t*0.3|0))%(s.x1-s.x0-6));
          R(g,X+s.x0+2,ry,2,2,pastel(r*0.2+t*0.05)); R(g,X+s.x0+5,ry,len,1,mix(P.blue,P.lavSh,0.5)); } }
    }); }
}
function keysGlow(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const k of KEYS){ let sx=((k.x-cam*spd.near)%W+W)%W; const col=pastel(t*0.12 + k.x*0.01); g.globalAlpha=0.35+0.25*Math.sin(t*3+k.ph); wrap(sx,X=>{ R(g,X,k.y+2,3,1,col); }); }
  for(const b of STREAMDECK){ let sx=((b.x-cam*spd.near)%W+W)%W; const col=pastel(t*0.1+b.ph*0.13); g.globalAlpha=0.6+0.3*Math.sin(t*2+b.ph); wrap(sx,X=>{ R(g,X+1,b.y+1,2,2,col); R(g,X+1,b.y+1,1,1,mix(col,'#fff',0.5)); }); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
const HEARTS=[]; { const r=mul(77); for(let i=0;i<9;i++) HEARTS.push({x:r()*W,y:62+r()*42,sp:3+r()*4,ph:r()*6.28,sz:r()<0.5?1:2}); }
function hearts(g,t,cam){ g.globalCompositeOperation='lighter';
  for(const h of HEARTS){ const life=((t*h.sp+h.ph*15)%52); const y=h.y-life; if(y<50)continue; const x=((h.x-cam*spd.mid+Math.sin(t*0.8+h.ph)*6)%W+W)%W; const col=pastel(h.ph*0.13); g.globalAlpha=Math.max(0,0.55*(1-life/52));
    if(h.sz>1){ R(g,x,y,1,1,col);R(g,x+2,y,1,1,col);R(g,x-1,y+1,4,1,col);R(g,x,y+2,2,1,col);} else R(g,x,y,1,1,col); }
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }
function deskGlow(g,t,cam){ g.globalCompositeOperation='lighter'; const base=cam*spd.near;
  for(let x=0;x<W;x++){ const col=pastel((x+base)*0.004+t*0.05); g.globalAlpha=0.12; R(g,x,FLOOR,1,3,col); g.globalAlpha=0.05; R(g,x,FLOOR+3,1,3,col);} 
  g.globalCompositeOperation='source-over'; g.globalAlpha=1; }

let t=0, playing=true;
function compose(){ mg.clearRect(0,0,W,H); const cam=window.__CAM;
  if(show.sky)layd(mg,Lz.sky,cam*spd.sky);
  if(show.far)layd(mg,Lz.far,cam*spd.far);
  if(show.far){ rgbStrip(mg,t,cam); hexLed(mg,t,cam); fairy(mg,t,cam); neon(mg,t,cam); }
  if(show.mid)layd(mg,Lz.mid,cam*spd.mid);
  if(show.mid){ screens(mg,t,cam); hearts(mg,t,cam); }
  if(show.near)layd(mg,Lz.near,cam*spd.near);
  keysGlow(mg,t,cam); deskGlow(mg,t,cam);
  if(show.gnd)layd(mg,Lz.gnd,cam*spd.gnd);
}
window.__L=Lz;
window.frame=(tms)=>{ t=tms/1000; compose(); };
function loop(){ compose(); sg.clearRect(0,0,W,78); sg.drawImage(main,0,50,W,78,0,0,W,78); if(playing)t+=1/60; requestAnimationFrame(loop); }

};
