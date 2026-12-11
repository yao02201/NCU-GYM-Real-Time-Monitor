const board = document.querySelector('#hero-led');
const canvas = board?.querySelector('canvas');
const ctx = canvas?.getContext('2d', { alpha: false });

if (ctx) {
  const W = 106, H = 36, S = 4;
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
  // One cycle per tap: curl, overhead triceps extension, or squat.
  // Each cycle shares the same neutral first and last poses.
  const frames = [
    [[7,23],[5,19],[7,15],[8,13],[7,15],[5,19],[7,23]],
    [[7,23],[9,14],[11,11],[10,2],[11,11],[9,14],[7,23]],
    [[7,23],[7,19],[7,16],[7,15],[7,16],[7,19],[7,23]],
  ];
  const pending = [];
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
  block(base,64,6,1,24,C.low); block(base,73,31,25,1,C.low);
  // A mint sparkle on the left and a tiny decorated tree on the right.
  block(base,72,8,3,1,C.evergreen); block(base,73,7,1,3,C.evergreen);
  px(base,101,4,C.weight);
  block(base,101,5,1,1,C.evergreen);
  block(base,100,6,3,2,C.evergreen);
  block(base,99,8,5,1,'#77b99c'); block(base,98,9,7,1,'#77b99c');
  px(base,100,7,C.trim); px(base,102,8,C.hatLight); px(base,101,10,'#b7825a');

  function paintCharacter(g,index,toss=null,pose=0,amount=0) {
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
      let elbowX=s*(7+(move===1&&bend?1:0)), elbowY=move===1&&bend?(bend===1?13:8):19-Math.round(3*lift);
      let handX=s*side+s*Math.round(lift), handHeight=handY-Math.round(11*lift);
      if(pose){
        elbowX=s*(7+Math.round((pose===1?2:3)*amount));
        elbowY=19-Math.round((pose===1?4:2)*amount);
        handX=s*(7+Math.round((pose===1?-1:5)*amount));
        handHeight=23-Math.round((pose===1?14:2)*amount);
      }
      l(s*4,15,elbowX,elbowY,C.sleeve); l(elbowX,elbowY,handX,handHeight,C.skin);
      if(!throwing?.released){
        b(handX-3,handHeight,7,1,C.weight);
        b(handX-3,handHeight-1,2,3,C.weight); b(handX+2,handHeight-1,2,3,C.weight);
      }
    }
    const shoulder=pose===2?Math.round(2*amount):0;
    b(-4-shoulder,15,10+2*shoulder,2,C.tee);
    if(shoulder>0){b(-4-shoulder,15,2,1,C.hatLight);b(4+shoulder,15,2,1,C.hatLight);}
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
      marks.add(row*W+col);
    }
    for(const key of marks)px(g,key%W,Math.floor(key/W),C.weight);
  }
  function playIntro() {
    if(!introPending||reduced.matches||document.hidden)return;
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
    for(const choice of choices)choice.disabled=value===ENERGY_MAX;
  }
  const energyColors=[
    [0,[208,165,244]], [5,[233,164,217]], [15,[245,171,147]],
    [20,[248,197,126]], [ENERGY_MAX,[255,219,141]],
  ];
  function paintEnergy(g) {
    // One unbroken row in the same square pixel grid as the wordmark.
    const width=43,lit=Math.round(width*energy/ENERGY_MAX);
    const index=energyColors.findIndex(([count],i)=>i>0&&energy<=count);
    const [start,a]=energyColors[index-1], [end,b]=energyColors[index];
    const mix=(energy-start)/(end-start);
    const fill='rgb('+a.map((c,i)=>Math.round(c+(b[i]-c)*mix)).join(',')+')';
    for(let i=0;i<width;i++)px(g,7+i,29,i<lit?fill:C.low);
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
  const POSE_AT=3720, REWARD_LENGTH=5190, REWARD_PACE=1.16;
  function rideCharacter(x,y,scale) {
    jumpPixels??=collectCharacterPixels(emptyHands);
    const mapped=new Map();
    for(const [dx,dy,color] of jumpPixels){
      const row=Math.round(y+dy*scale),col=Math.round(x+dx*scale);
      if(col>=0&&col<W&&row>=0&&row<H)mapped.set(row*W+col,color);
    }
    for(const [key,color] of mapped)px(ctx,key%W,Math.floor(key/W),color);
  }
  function paintFinale(elapsed) {
    const amount=smooth(elapsed/400);
    if(rewardMove===2){
      const catchAt=660, catchX=79, rideY=10;
      const joined=elapsed>=catchAt;
      const rideX=joined?catchX+44*clamp((elapsed-catchAt)/690):33+(catchX-33)*elapsed/catchAt;
      paintRide(rideX,rideY,1);
      if(joined){
        if(rideX+6<W+8)rideCharacter(rideX+6,rideY+2,.58);
        paintRide(rideX,rideY,1,true);
      }else{
        const u=clamp((elapsed-150)/(catchAt-150));
        if(u===0)paintCharacter(ctx,0,emptyHands);
        else rideCharacter(85,19-7*u-16*u*(1-u),1-.42*smooth(u));
      }
    }else{
      const id=rewardMove===0?1:2;
      paintCharacter(ctx,0,emptyHands,id,amount);
      if(amount>.7){
        const color=id===1?'#ead0f8':'#f5cd89';
        const spots=id===1?[[73,12],[98,12]]:[[74,16],[97,16]];
        for(const [x,y] of spots){
          px(ctx,x,y-1,color);px(ctx,x-1,y,color);px(ctx,x,y,color);px(ctx,x+1,y,color);
        }
      }
    }
  }
  function paintReward(elapsed) {
    ctx.drawImage(complete,0,0);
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
    paintEnergy(ctx);
    firework(19,8,.65,'#f8cd83'); firework(57,7,.63,'#e9a9e7');
    if(rewardMove!==2)paintRide(28,4,1);
    paintFinale(rewardMove===2?690:450); paintStar(ctx,101,4);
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
  function updateLabel() {
    const zh=document.documentElement.lang.startsWith('zh');
    meter.setAttribute('aria-label',zh?'累積能量':'Energy');
    const names=zh?['二頭彎舉','三頭伸展','深蹲']:['Arms','Triceps','Squat'];
    choiceGroup.setAttribute('aria-label',zh?'選擇訓練動作':'Choose exercise');
    for(const choice of choices){
      const idx=Number(choice.dataset.ledExercise);
      choice.firstElementChild.textContent=names[idx];
      choice.setAttribute('aria-pressed',String(idx===selected));
    }
    button.setAttribute('aria-label',zh?`做一次${names[selected]}`:`Do one rep: ${names[selected]}`);
  }
  for(const choice of choices) choice.addEventListener('click',()=>{
    selected=Number(choice.dataset.ledExercise);
    updateLabel();
  });
  button.addEventListener('click',()=>{
    if(rewarding||energy>=ENERGY_MAX)return;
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
    if(!event.matches)return;
    finishIntro();
    if(rewarding&&rewardRaf){
      cancelAnimationFrame(rewardRaf);
      rewardRaf=0;
      showStillReward();
    }
  });
  updateLabel(); draw(0); board.hidden=false; board.closest('.hero-copy').classList.add('led-ready');
  if(reduced.matches)introPending=false;
  playIntro();
}
