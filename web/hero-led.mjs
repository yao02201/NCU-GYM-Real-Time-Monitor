const board = document.querySelector('#hero-led');
const canvas = board?.querySelector('canvas');
const ctx = canvas?.getContext('2d', { alpha: false });

if (ctx) {
  const W = 106, H = 36, S = 4, FOOTLINE_Y = 31;
  const C = { bg: '#291f38', dim: '#392c4a', low: '#5a4a6c', title: '#dfbef8', shade: '#8b67b3',
    skin: '#f3ddd0', deep: '#c99ca3', blush: '#eab6bc', tee: '#ce727b', teeDark: '#864455', sleeve: '#a95765', hat: '#bd596c', hatLight: '#de818d', trim: '#fcf0d9', evergreen: '#91c9ad', shoe: '#f0dccc', weight: '#eec582' };
  const glyphs = [
    ['1','0','1','1','1','1','1'], ['000','000','000','111','000','000','000'],
    ['01110','11001','11000','11011','11001','11001','01110'],
    ['11011','11011','01010','01110','00100','00100','00100'],
    ['1100011','1110111','1111111','1101011','1100011','1100011','1100011'],
  ];
  const button = board.querySelector('.led-lifter');
  const choices = [...board.querySelectorAll('[data-led-exercise]')];
  const choiceGroup = board.querySelector('.led-exercises');
  const meter = board.querySelector('.led-energy-sr');
  const ENERGY_MAX = 23;
  let energy = 0, rewardRaf = 0, rewardTimer = 0, rewarding = false, starlit = false, rewardMove = 0, jumpPixels = null;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // One cycle per tap: curl, dumbbell lateral raise, or squat.
  // Each cycle shares the same neutral first and last poses.
  const frames = [
    [[7,23],[5,19],[7,15],[8,13],[7,15],[5,19],[7,23]],
    [[7,23],[11,22],[14,19],[15,15],[14,19],[11,22],[7,23]],
    [[7,23],[7,19],[7,16],[7,15],[7,16],[7,19],[7,23]],
  ];
  const pending = [];
  let sleeping=false, sleepTimer=0;
  let introRaf = 0, introPending = true, tossedWeight = 0;
  let raf = 0, phase = 0, previousTick = 0, lastTap = -Infinity, cadence = 330, drawn = 0, selected = 0, move = 0;
  const backing = document.createElement('canvas');
  backing.width = W * S; backing.height = H * S;
  const base = backing.getContext('2d');
  const px = (g, x, y, color) => { g.fillStyle = color; g.fillRect(x*S, y*S, S-1, S-1); };
  function block(g, x, y, width, height, color) {
    for (let j=0; j<height; j++) for (let i=0; i<width; i++) px(g,x+i,y+j,color);
  }
  function line(g,x,y,x2,y2,color,thickness = 2) {
    const n=Math.max(Math.abs(x2-x),Math.abs(y2-y),1);
    for(let i=0;i<=n;i++) block(g,Math.round(x+(x2-x)*i/n),Math.round(y+(y2-y)*i/n),thickness,thickness,color);
  }
  function letter(g,glyph,x,y,color) {
    glyph.forEach((row, iy) => [...row].forEach((cell,ix) => {
      if(cell==='1') block(g,x+ix*2,y+iy*2,2,2,color);
    }));
  }
  base.fillStyle = C.bg; base.fillRect(0,0,W*S,H*S);
  block(base,0,0,W,H,C.dim);
  let x=7;
  const titles=glyphs.map((glyph,i)=>{
    const position=x;
    x+=glyph[0].length*2+(i===0?3:2);
    return {glyph,x:position};
  });
  block(base,64,6,1,24,C.low); block(base,73,FOOTLINE_Y,25,1,C.low);
  // A mint sparkle on the left and a tiny decorated tree on the right.
  block(base,72,8,3,1,C.evergreen); block(base,73,7,1,3,C.evergreen);
  px(base,101,4,C.weight);
  block(base,101,5,1,1,C.evergreen);
  block(base,100,6,3,2,C.evergreen);
  block(base,99,8,5,1,'#77b99c'); block(base,98,9,7,1,'#77b99c');
  px(base,100,7,C.trim); px(base,102,8,C.hatLight); px(base,101,10,'#b7825a');

  function paintCharacter(g,index,toss=null) {
    const X=85,Y=3;
    const bend=Math.min(index,6-index);
    const depth=move===2?[0,1,3,5][bend]:0;
    const b=(x,y,w,h,c)=>block(g,X+x,Y+y+depth,w,h,c);
    const l=(x,y,x2,y2,c)=>line(g,X+x,Y+y+depth,X+x2,Y+y2+depth,c);
    const [side, handY] = frames[move][index];
    b(-4,7,9,6,C.skin); b(-2,13,5,2,C.deep);
    b(-4,4,9,2,C.hat); b(-3,3,7,1,C.hatLight); b(-2,2,6,1,C.hatLight); b(0,1,4,1,C.hatLight);
    b(4,3,2,2,C.trim); b(-5,6,10,1,C.trim);
    b(-2,9,1,1,C.bg); b(2,9,1,1,C.bg); b(-3,11,1,1,C.blush); b(3,11,1,1,C.blush); b(0,11,1,1,C.deep);
    for(const s of [-1,1]) {
      const ankle=s*4, knee=s*(4+depth*.6);
      line(g,X+s*3,Y+22+depth,X+Math.round(knee),Y+24,C.teeDark);
      line(g,X+Math.round(knee),Y+24,X+ankle,Y+26,C.teeDark);
      block(g,X+(s<0?-6:3),Y+26,5,2,C.shoe);
      const throwing=toss&&(toss.side==='both'||s===(toss.side??-1))?toss:null;
      const lift=throwing?.lift??0;
      const shoulderRaise=move===1&&bend>0;
      const elbowX=s*(shoulderRaise?[7,8,9,10][bend]:7);
      const elbowY=shoulderRaise?[19,19,17,16][bend]:19-Math.round(3*lift);
      let handX=s*side+s*Math.round(lift), handHeight=handY-Math.round(11*lift);
      l(s*4,15,elbowX,elbowY,C.sleeve); l(elbowX,elbowY,handX,handHeight,C.skin);
      if(!throwing?.released){
        b(handX-3,handHeight,7,1,C.weight);
        b(handX-3,handHeight-1,2,3,C.weight); b(handX+2,handHeight-1,2,3,C.weight);
      }
    }
    b(-4,15,10,2,C.tee);
    b(-3,17,8,5,C.tee); b(-3,22,8,2,C.teeDark); b(0,16,1,1,C.trim); b(0,18,1,3,C.trim); b(-2,21,6,1,C.teeDark); b(0,21,2,1,C.weight);
  }
  function clamp(value) {return Math.max(0,Math.min(1,value));}
  function smooth(value) {const t=clamp(value);return t*t*(3-2*t);}
  function paintTitle(g,front=99,initialI=1) {
    for (const [i,part] of titles.entries()) {
      // The runner leaves each letter lit once it passes its left edge.
      const alpha=i===0?initialI:smooth((front-part.x)/4);
      if (!alpha) continue;
      g.globalAlpha=alpha;
      letter(g,part.glyph,part.x+1,13,C.shade);
      letter(g,part.glyph,part.x,12,C.title);
    }
    g.globalAlpha=1;
  }
  const complete=backing.cloneNode();
  const completeCtx=complete.getContext('2d');
  completeCtx.drawImage(backing,0,0);
  paintTitle(completeCtx);
  function draw(index=0) {
    if(sleeping){paintSleep();return;}
    ctx.drawImage(complete,0,0);
    paintEnergy(ctx);
    if(starlit)paintStar(ctx,101,4);
    paintCharacter(ctx,index,tossedWeight?{released:true,side:tossedWeight===2?'both':tossedWeight}:null);
  }
  function collectCharacterPixels(toss=null) {
    const sprite=backing.cloneNode();
    const g=sprite.getContext('2d');
    paintCharacter(g,0,toss);
    const {data}=g.getImageData(0,0,W*S,H*S);
    const pixels=[];
    for(let y=0;y<H;y++) for(let x=0;x<W;x++) {
      const index=(y*S*W*S+x*S)*4;
      if(data[index+3])pixels.push([x-85,y-19,`rgb(${data[index]},${data[index+1]},${data[index+2]})`]);
    }
    return pixels;
  }
  function tossPath(t) {
    return {x:77-69*t,y:15+4*t-48*t*(1-t)};
  }
  function throwWeight(g,x,y,angle,scale=1) {
    const c=Math.cos(angle),s=Math.sin(angle),marks=new Set();
    for(let dx=-3;dx<=3;dx++)for(let dy=-1;dy<=1;dy++){
      if(dy!==0&&Math.abs(dx)<2)continue;
      const col=Math.round(x+(dx*c-dy*s)*scale),row=Math.round(y+(dx*s+dy*c)*scale);
      if(col>=0&&col<W&&row>=0&&row<H)marks.add(row*W+col);
    }
    for(const key of marks)px(g,key%W,Math.floor(key/W),C.weight);
  }
  function playIntro() {
    if(sleeping||!introPending||reduced.matches||document.hidden)return;
    introPending=false;
    const pixels=collectCharacterPixels();
    const walkTime=1380, windupTime=150, flightTime=510, shapeTime=180;
    const duration=walkTime+windupTime+flightTime+shapeTime;
    let start;
    function showToss(elapsed) {
      ctx.drawImage(backing,0,0);
      paintEnergy(ctx);
      const u=(elapsed-windupTime)/flightTime;
      const lettering=smooth((elapsed-windupTime-flightTime)/shapeTime);
      paintTitle(ctx,99,lettering);
      if(u<0){
        paintCharacter(ctx,0,{lift:smooth(elapsed/windupTime),released:false});
        return;
      }
      paintCharacter(ctx,0,{lift:1-smooth(u/.5),released:true});
      if(u<1){
        for(let i=3;i>=1;i--){
          const tail=u-i*.055;
          if(tail<0)continue;
          const pos=tossPath(tail);
          ctx.globalAlpha=(4-i)*.10;
          px(ctx,Math.round(pos.x),Math.round(pos.y),C.weight);
        }
        ctx.globalAlpha=1;
        const pos=tossPath(u);
        throwWeight(ctx,pos.x,pos.y,u*Math.PI*2.5);
      }else if(lettering<1){
        ctx.globalAlpha=1-lettering;
        throwWeight(ctx,8,19,Math.PI/2,1-.6*lettering);
      }
      ctx.globalAlpha=1;
    }
    function show(elapsed) {
      if(elapsed>=walkTime){showToss(elapsed-walkTime);return;}
      ctx.drawImage(backing,0,0);
      paintEnergy(ctx);
      const progress=clamp(elapsed/walkTime);
      const x=7+78*progress;
      const wave=Math.sin(progress*Math.PI*12);
      const slow=smooth((1-progress)/.18);
      const y=19-Math.abs(wave)*1.4*slow;
      const blend=smooth((progress-.40)/.57);
      paintTitle(ctx,x,0);
      if(blend<1){
        ctx.globalAlpha=1-blend;
        const ix=Math.round(x),iy=Math.round(y),step=Math.round(2*wave*slow);
        letter(ctx,glyphs[0],ix,iy-7,C.title);
        line(ctx,ix,iy+6,ix-1-step,iy+9-(step<0),C.title,1);
        line(ctx,ix+1,iy+6,ix+2+step,iy+9-(step>0),C.title,1);
      }
      if(blend>0){
        const growing=new Map(), spread=.24+.76*blend, rise=.61+.39*blend;
        for(const [dx,dy,color] of pixels){
          const foot=dy>=9&&Math.abs(dx)<=7;
          const stride=foot?Math.round((dx<0?-1:1)*wave*2*slow):0;
          const col=Math.round(x+dx*spread)+stride;
          const row=Math.round(y+dy*rise)-(foot&&stride>0?1:0);
          growing.set(row*W+col,color);
        }
        ctx.globalAlpha=blend;
        for(const [key,color] of growing)px(ctx,key%W,Math.floor(key/W),color);
      }
      ctx.globalAlpha=1;
    }
    show(0);
    function advance(now) {
      start??=now;
      const elapsed=Math.max(0,now-start);
      if(elapsed>=duration){introRaf=0;tossedWeight=-1;draw(0);return;}
      show(elapsed);
      introRaf=requestAnimationFrame(advance);
    }
    introRaf=requestAnimationFrame(advance);
  }
  function finishIntro() {
    introPending=false;
    if(!introRaf)return;
    cancelAnimationFrame(introRaf);
    introRaf=0;
    draw(0);
  }
  function setEnergy(value) {
    energy=value;
    meter.setAttribute('aria-valuenow',String(value));
    for(const choice of choices)choice.disabled=sleeping||value===ENERGY_MAX;
  }
  const energyColors=[
    [0,[208,165,244]], [5,[233,164,217]], [15,[245,171,147]],
    [20,[248,197,126]], [ENERGY_MAX,[255,219,141]],
  ];
  function paintEnergy(g) {
    // One unbroken row in the same square pixel grid as the wordmark.
    const first=titles[0].x,last=titles.at(-1);
    const wordmarkWidth=last.x+last.glyph[0].length*2-first;
    const width=39,left=first+Math.floor((wordmarkWidth-width)/2);
    const lit=Math.round(width*energy/ENERGY_MAX);
    const index=energyColors.findIndex(([count],i)=>i>0&&energy<=count);
    const [start,a]=energyColors[index-1], [end,b]=energyColors[index];
    const mix=(energy-start)/(end-start);
    const fill='rgb('+a.map((c,i)=>Math.round(c+(b[i]-c)*mix)).join(',')+')';
    for(let i=0;i<width;i++)px(g,left+i,FOOTLINE_Y,i<lit?fill:C.low);
  }
  function paintStar(g,x,y) {
    x=Math.round(x); y=Math.round(y);
    block(g,x-2,y,5,1,'#efc578'); block(g,x,y-2,1,5,'#efc578');
    block(g,x-1,y,3,1,'#ffe5a1'); block(g,x,y-1,1,3,'#ffe5a1');
    px(g,x,y,'#fff4d5');
  }
  const sleigh = [
    '...wwww.....','..wwwww.....','..wwwww...rr','.wrrrrrrrrrr',
    '..rrrrrrrrr.','...rrrrrrr..','...y.....y..','..yyyyyyyyy.',
  ];
  const deer = [
    '........a..a...','.........aa....','.........abbb..','.........bbeer.',
    '....bbbbbbby...','...bbbbybbbb...','...bbbbbbbb....','....a...a......',
    '...a.....a.....','...a......a....',
  ];
  const rideColors={w:'#ffe2c4',r:'#e48087',a:'#b78773',b:'#d7a27e',y:'#efc578',e:'#4d354b'};
  function paintRide(x,y,facing,frontOnly=false) {
    const dot=(dx,dy,c)=>px(ctx,Math.round(x+(facing>0?dx:30-dx)),Math.round(y+dy),c);
    if(!frontOnly)for(let dx=10;dx<19;dx++)dot(dx,6,'#efc578');
    for(const [bitmap,left,top] of [[sleigh,0,3],[deer,15,0]]) {
      for(const [dy,row] of bitmap.entries()) for(const [dx,c] of [...row].entries()) {
        if(c!=='.'&&(!frontOnly||(bitmap===sleigh&&dy>=3)))dot(left+dx,top+dy,rideColors[c]);
      }
    }
  }
  function firework(x,y,u,color) {
    if(u<0||u>=1)return;
    const radius=1+8*smooth(u);
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,r=radius*(i%2?.87:1);
      ctx.globalAlpha=1-u*.82;
      px(ctx,Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r+u*2),color);
      if(i%2===0&&u<.75){
        ctx.globalAlpha=(1-u)*.48;
        px(ctx,Math.round(x+Math.cos(a)*(r-1.8)),Math.round(y+Math.sin(a)*(r-1.8)+u*2),color);
      }
    }
    ctx.globalAlpha=1;
  }
  const emptyHands={side:'both',released:true};
  const POSE_AT=3720, REWARD_LENGTH=5660, REWARD_PACE=1.16;
  // Sparse, out-of-phase glows. Nothing flashes in unison or at full brightness.
  const twinkleCells=Array.from({length:W*H},(_,i)=>i).filter(i=>{
    const x=i%W,y=Math.floor(i/W);
    return x>1&&x<W-2&&y>1&&y<H-2&&
      ((x*37+y*59+x*y*23)%137)<3;
  }).map(i=>[i%W,Math.floor(i/W),i]);
  function twinkle(elapsed, still=false) {
    const veil=still?.8:smooth(elapsed/240)*smooth((REWARD_LENGTH-elapsed)/380);
    for(const [x,y,i] of twinkleCells){
      const cycle=1100+i%970;
      const u=still?(i%101)/101:((elapsed+(i*137)%cycle)%cycle)/cycle;
      const envelope=Math.sin(Math.PI*u)**5;
      if(envelope<.14)continue;
      ctx.globalAlpha=.42*veil*envelope;
      px(ctx,x,y,[C.title,C.evergreen,C.weight][i%3]);
    }
    ctx.globalAlpha=1;
  }
  function rideCharacter(x,y,scale) {
    jumpPixels??=collectCharacterPixels(emptyHands);
    const mapped=new Map();
    for(const [dx,dy,color] of jumpPixels){
      const row=Math.round(y+dy*scale),col=Math.round(x+dx*scale);
      if(col>=0&&col<W&&row>=0&&row<H)mapped.set(row*W+col,color);
    }
    for(const [key,color] of mapped)px(ctx,key%W,Math.floor(key/W),color);
  }
  function poseTools(){
    const b=(x,y,w,h,c)=>block(ctx,85+x,3+y,w,h,c);
    const l=(x,y,x2,y2,c,t=2)=>line(ctx,85+x,3+y,85+x2,3+y2,c,t);
    return {b,l};
  }
  function poseHead(b,back=false,profile=false){
    const r=profile?3:5;
    b(-r+1,7,r*2-1,6,back?C.deep:C.skin);
    b(-2,13,5,2,C.deep);
    b(-r+1,4,r*2-1,2,C.hat); b(-r+2,3,r*2-2,1,C.hatLight);
    b(-2,2,6,1,C.hatLight);b(0,1,4,1,C.hatLight);b(4,3,2,2,C.trim);
    b(-r,6,r*2,1,C.trim);
    if(back){b(-3,7,7,2,'#ad7d8c');b(-2,9,5,1,'#ad7d8c');}
    else if(profile){b(2,9,1,1,C.bg);b(2,11,2,1,C.blush);}
    else{b(-2,9,1,1,C.bg);b(2,9,1,1,C.bg);b(-3,11,1,1,C.blush);b(3,11,1,1,C.blush);}
  }
  function poseLegs(b,l){
    for(const s of [-1,1]){
      l(s*2,22,s*4,26,C.teeDark);
      b(s<0?-6:3,26,5,2,C.shoe);
    }
    b(-3,22,8,2,C.teeDark); b(0,22,2,1,C.weight);
  }
  function poseAccent(x,y,color){
    block(ctx,x-1,y,3,1,color);block(ctx,x,y-1,1,3,color);
  }
  function paintBackPose(elapsed){
    const {b,l}=poseTools();
    poseLegs(b,l);
    if(elapsed<470){
      // Lift the red top over the head, then send it fluttering to the side.
      const pull=smooth(elapsed/400), lift=Math.round(13*pull);
      b(-4,15,10,3,C.skin); b(-3,18,8,4,C.skin);
      b(-2,19,1,2,C.deep);b(3,19,1,2,C.deep);
      poseHead(b);
      for(const s of [-1,1]){
        const handX=s*(6-Math.round(2*pull)),handY=22-lift;
        l(s*4,16,s*7,19-Math.round(9*pull),C.skin);
        l(s*7,19-Math.round(9*pull),handX,handY,C.skin);
      }
      b(-4,15-lift,10,2,C.tee); b(-3,17-lift,8,5,C.tee);
      b(-3,21-lift,8,1,C.trim);b(0,17-lift,1,3,C.trim);
      return;
    }
    const spin=clamp((elapsed-470)/250), profile=spin<.82;
    const flare=smooth((elapsed-690)/290);
    const width=profile?3:4+Math.round(2*flare);
    const left=-width,right=width;
    for(const s of [-1,1]){
      const elbowX=s*(6+Math.round(5*flare)),elbowY=19-Math.round(3*flare);
      const handX=s*(5+Math.round(4*flare)),handY=22-Math.round(11*flare);
      l(s*(width-1),16,elbowX,elbowY,C.deep,3);
      l(elbowX,elbowY,handX,handY,C.skin,2);
      b(s*(width-1)-1,15,3,3,C.skin);
    }
    b(left,15,right-left+1,3,C.skin);b(left+1,18,right-left-1,2,C.skin);
    b(-3,20,8,2,C.skin);
    if(!profile){
      l(-4,16,-2,19,C.deep,1);l(4,16,2,19,C.deep,1);
      b(0,15,1,6,C.deep);b(-3,15,2,1,C.trim);b(2,15,2,1,C.trim);
    }
    poseHead(b,!profile,profile);
    if(elapsed<910){
      const u=clamp((elapsed-470)/440);
      const x=-Math.round(4+18*u),y=2+Math.round(24*u*u-13*u*(1-u));
      b(x,y,7-Math.round(3*u),3,C.tee);b(x+1,y+3,3,1,C.trim);
    }
    if(flare>.85){poseAccent(72,15,C.evergreen);poseAccent(98,15,C.weight);}
  }
  function paintArmPose(elapsed){
    const {b,l}=poseTools();
    const roll=smooth(elapsed/430), curl=smooth((elapsed-290)/340);
    const pulse=elapsed<560?0:(1-Math.cos((elapsed-560)/390*Math.PI*2))*.5;
    poseLegs(b,l);
    for(const s of [-1,1]){
      const up=19-Math.round(3*curl), hand=22-Math.round(11*curl);
      const x=s*(7+Math.round(4*curl));
      l(s*4,16,x,up,C.skin,2);
      l(x,up,s*(6+Math.round(4*curl)),hand,C.skin,2);
      const bulk=1+Math.round(2*pulse);
      b(s<0?x-bulk+1:x,up-1,bulk+2,2+Math.round(2*pulse),C.blush);
      b(s<0?x-bulk+1:x+1,up-1,bulk,1,C.trim);
      const cuff=s*(7-Math.round(2*roll));
      l(s*4,15,cuff,18-Math.round(2*roll),C.tee,3);
      b(cuff-1,18-Math.round(2*roll),3,1,C.trim);
      b(s*(6+Math.round(4*curl))-1,hand-1,3,2,C.skin);
    }
    b(-4,15,10,2,C.tee);b(-3,17,8,5,C.tee);
    b(0,16,1,1,C.trim);b(0,18,1,3,C.trim);
    poseHead(b);
    if(pulse>.75){poseAccent(71,15,C.title);poseAccent(100,15,C.title);}
  }
  function paintFinale(elapsed){
    if(rewardMove===2){
      const takeOff=470, catchAt=1240, catchX=79, rideY=15;
      const joined=elapsed>=catchAt;
      const rideX=joined?catchX+43*clamp((elapsed-catchAt)/630):12+(catchX-12)*elapsed/catchAt;
      paintRide(rideX,rideY,1);
      if(joined){
        if(rideX+6<W+8)rideCharacter(rideX+6,rideY+2,.60);
        paintRide(rideX,rideY,1,true);
      }else if(elapsed<takeOff){
        const load=smooth(elapsed/takeOff);
        paintCharacter(ctx,Math.min(3,Math.floor(load*4)),emptyHands);
        if(load>.75){px(ctx,77,30,C.weight);px(ctx,94,30,C.weight);}
      }else{
        const u=clamp((elapsed-takeOff)/(catchAt-takeOff));
        const scale=1-.40*smooth(u/.50);
        rideCharacter(85,24-7*u-44*u*(1-u),scale);
      }
    }else if(rewardMove===0)paintArmPose(elapsed);
    else paintBackPose(elapsed);
  }
  function paintReward(elapsed) {
    ctx.drawImage(complete,0,0);
    twinkle(elapsed);
    paintTitle(ctx);
    paintEnergy(ctx);
    const throwAt=3040, windup=170, air=505;
    const charge=clamp((elapsed-throwAt)/windup);
    const flight=(elapsed-throwAt-windup)/air;
    if(elapsed<POSE_AT)
      paintCharacter(ctx,0,{side:'both',lift:flight>=0?1-smooth(flight/.52):smooth(charge),released:flight>=0});
    firework(28,8,(elapsed-50)/1050,'#f8cd83');
    firework(53,7,(elapsed-380)/1080,'#e9a9e7');
    firework(71,10,(elapsed-670)/960,'#addfc7');
    if(elapsed>=900&&elapsed<2030){
      const u=(elapsed-900)/1130;
      paintRide(-32+140*u,2+2*Math.sin(u*Math.PI),1);
    }
    if(elapsed>=2070&&elapsed<3130){
      const u=(elapsed-2070)/1060;
      paintRide(107-141*u,4-2*Math.sin(u*Math.PI),-1);
    }
    if(flight>=0&&flight<1){
      const x=93+8*flight,y=15-11*flight-19*flight*(1-flight);
      const blend=smooth((flight-.35)/.55);
      ctx.globalAlpha=1-blend;
      throwWeight(ctx,x,y,flight*Math.PI*2,1-.45*blend);
      ctx.globalAlpha=blend;
      paintStar(ctx,x,y);
      ctx.globalAlpha=1;
      const escapeX=77-88*flight,escapeY=15+4*flight-53*flight*(1-flight);
      if(escapeX>-4)throwWeight(ctx,escapeX,escapeY,-flight*Math.PI*3);
    }else if(flight>=1)paintStar(ctx,101,4);
    if(elapsed>=POSE_AT)paintFinale(elapsed-POSE_AT);
  }
  function finishReward() {
    cancelAnimationFrame(rewardRaf); clearTimeout(rewardTimer);
    rewardRaf=rewardTimer=0;
    rewarding=false; starlit=true; tossedWeight=2;
    setEnergy(0); draw(0);
  }
  function showStillReward() {
    ctx.drawImage(complete,0,0);
    twinkle(0,true);
    paintTitle(ctx);
    paintEnergy(ctx);
    firework(19,8,.65,'#f8cd83'); firework(57,7,.63,'#e9a9e7');
    if(rewardMove!==2)paintRide(28,4,1);
    paintFinale(rewardMove===2?1240:rewardMove===0?750:1050); paintStar(ctx,101,4);
    rewardTimer=setTimeout(finishReward,1450);
  }
  function playReward() {
    if(rewarding||document.hidden)return;
    rewarding=true;
    if(reduced.matches){showStillReward();return;}
    let start;
    function advance(now) {
      start??=now;
      const elapsed=(now-start)/REWARD_PACE;
      if(elapsed>=REWARD_LENGTH){finishReward();return;}
      paintReward(elapsed);
      rewardRaf=requestAnimationFrame(advance);
    }
    rewardRaf=requestAnimationFrame(advance);
  }
  function setPose(index) {
    if (index !== drawn) { draw(index); drawn = index; }
  }
  function tick(now) {
    const duration = Math.min(cadence, pending.length > 1 ? 190 : 330);
    phase += Math.max(0, Math.min(now - previousTick, 34)) / duration;
    previousTick = now;
    if (phase >= 1) {
      setPose(0);
      pending.shift();
      move=pending[0]??selected;
      phase = 0;
    } else {
      setPose(reduced.matches ? (phase < .7 ? 3 : 0) : Math.min(6,Math.floor(phase*7)));
    }
    raf = pending.length ? requestAnimationFrame(tick) : 0;
    if(!raf&&energy===ENERGY_MAX)playReward();
  }
  // Night mode uses the page's opening-hours state. All pixels remain in the LED grid.
  const sleepSanta=[
    '....rrr...........',
    '...rrrrrw.........',
    '..wwwwwww.........',
    '..hhhhehh.........',
    '..hhhhhhdrrrrrr...',
    '.pphhhhwwrrrrrrr..',
    'ppppppprrrrrrrrrr.',
    'ppppppprrrrrrrrdd.',
    '...pp..ddddddddd..',
  ];
  const sleepDeer=[
    '.........a..a....',
    '.......a.a.a.....',
    '........aaa......',
    '.........abb.....',
    '.......bbbeeb....',
    '...bbbbbbbbby....',
    '..bbbbbbbbbb.....',
    '.bbbbbbbbbbb.....',
    '.bbbbbbbbddd.....',
    '..dddddddddd.....',
  ];
  const sleepColors={r:C.hatLight,w:C.trim,h:C.skin,e:C.bg,d:C.teeDark,p:'#b7a0ce',a:'#b78773',b:'#d7a27e',y:'#efc578'};
  const zGlyph=['111','001','010','100','111'];
  function sleepSprite(bitmap,x,y){
    bitmap.forEach((row,dy)=>[...row].forEach((cell,dx)=>{
      if(cell!=='.'&&x+dx<W&&y+dy<H)px(ctx,x+dx,y+dy,sleepColors[cell]);
    }));
  }
  function paintSleep(now=performance.now()){
    ctx.drawImage(complete,0,0);
    paintEnergy(ctx);
    // A pillow, Santa's red cap and blanket; the reindeer's antlers and closed eyes.
    sleepSprite(sleepSanta,67,22);
    sleepSprite(sleepDeer,88,21);
    const breathe=reduced.matches?0:Math.round(Math.sin(now/1000)*.5+.5);
    block(ctx,77,25-breathe,6,1,C.hatLight);
    // Dim idle glitter, with two staggered rising Zs.
    const age=reduced.matches?.40:(now%4200)/4200;
    for(let i=0;i<2;i++){
      const u=(age+i*.50)%1;
      const x=72+i*21+Math.round(u*4), y=17-Math.round(u*9);
      ctx.globalAlpha=reduced.matches?.75:Math.sin(Math.PI*u)*.85;
      zGlyph.forEach((row,dy)=>[...row].forEach((cell,dx)=>{if(cell==='1')px(ctx,x+dx,y+dy,C.title);}));
    }
    ctx.globalAlpha=1;
  }
  function stopSleep(){clearInterval(sleepTimer);sleepTimer=0;}
  function startSleep(){
    stopSleep();paintSleep();
    if(!document.hidden&&!reduced.matches)sleepTimer=setInterval(()=>paintSleep(),170);
  }
  function syncSleep(){
    const next=document.body.hasAttribute('data-gym-night');
    if(next===sleeping)return;
    sleeping=next;
    if(sleeping){
      cancelAnimationFrame(raf);raf=0;pending.length=0;phase=0;drawn=0;
      cancelAnimationFrame(introRaf);introRaf=0;introPending=false;
      if(rewarding||energy===ENERGY_MAX){cancelAnimationFrame(rewardRaf);clearTimeout(rewardTimer);rewarding=false;rewardRaf=rewardTimer=0;setEnergy(0);}
      button.disabled=true;for(const choice of choices)choice.disabled=true;
      startSleep();
    }else{
      stopSleep();button.disabled=false;setEnergy(energy);
      move=selected;drawn=0;draw(0);
    }
    updateLabel();
  }
  function updateLabel() {
    const zh=document.documentElement.lang.startsWith('zh');
    meter.setAttribute('aria-label',zh?'累積能量':'Energy');
    const names=zh?['二頭彎舉','飛鳥側平舉','深蹲']:['Arms','Shoulders','Squat'];
    choiceGroup.setAttribute('aria-label',zh?'選擇訓練動作':'Choose exercise');
    for(const choice of choices){
      const idx=Number(choice.dataset.ledExercise);
      choice.firstElementChild.textContent=names[idx];
      choice.setAttribute('aria-pressed',String(idx===selected));
    }
    button.setAttribute('aria-label',sleeping?(zh?'聖誕小人與馴鹿正在休息':'Santa and the reindeer are sleeping'):(zh?`做一次${names[selected]}`:`Do one rep: ${names[selected]}`));
  }
  for(const choice of choices) choice.addEventListener('click',()=>{
    selected=Number(choice.dataset.ledExercise);
    updateLabel();
  });
  button.addEventListener('click',()=>{
    if(sleeping||rewarding||energy>=ENERGY_MAX)return;
    finishIntro();
    setEnergy(energy+1);
    if(energy===ENERGY_MAX)rewardMove=selected;
    tossedWeight=0;
    const now=performance.now();
    cadence=Math.max(90,Math.min(330,now-lastTap));
    lastTap=now;
    pending.push(selected);
    if(raf){draw(drawn);return;}
    move=pending[0];
    phase=reduced.matches?0:.15;
    setPose(reduced.matches?3:1);
    previousTick=now;
    raf=requestAnimationFrame(tick);
  });
  document.addEventListener('visibilitychange',()=>{
    if(sleeping){if(document.hidden)stopSleep();else startSleep();return;}
    if(!document.hidden){playIntro();if(energy===ENERGY_MAX&&!raf)playReward();return;}
    if(rewarding)finishReward();
    if(introRaf)finishIntro();
    cancelAnimationFrame(raf);
    pending.length=0;
    raf=0;
    setPose(0);
  });
  new MutationObserver(updateLabel).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  reduced.addEventListener('change',event=>{
    if(sleeping){startSleep();return;}
    if(!event.matches)return;
    finishIntro();
    if(rewarding&&rewardRaf){
      cancelAnimationFrame(rewardRaf);
      rewardRaf=0;
      showStillReward();
    }
  });
  updateLabel(); draw(0); board.hidden=false; board.closest('.hero-copy').classList.add('led-ready');
  new MutationObserver(syncSleep).observe(document.body,{attributes:true,attributeFilter:['data-gym-night']});
  syncSleep();
  if(reduced.matches)introPending=false;
  playIntro();
}
