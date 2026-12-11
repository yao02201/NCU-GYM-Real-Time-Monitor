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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // One cycle per tap: curl, overhead triceps extension, or squat.
  // Each cycle shares the same neutral first and last poses.
  const frames = [
    [[7,23],[5,19],[7,15],[8,13],[7,15],[5,19],[7,23]],
    [[7,23],[9,14],[11,11],[10,2],[11,11],[9,14],[7,23]],
    [[7,23],[7,19],[7,16],[7,15],[7,16],[7,19],[7,23]],
  ];
  const pending = [];
  let introRaf = 0, introPending = true, tossedWeight = false;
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
  block(base,7,29,44,1,C.low); block(base,7,29,16,1,C.shade);
  block(base,64,6,1,24,C.low); block(base,73,31,25,1,C.low);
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
      const throwing=s===-1?toss:null;
      const lift=throwing?.lift??0;
      const elbowX=s*(7+(move===1&&bend?1:0)), elbowY=move===1&&bend?(bend===1?13:8):19-Math.round(3*lift);
      const handX=s*side-Math.round(lift), handHeight=handY-Math.round(11*lift);
      l(s*4,15,elbowX,elbowY,C.sleeve); l(elbowX,elbowY,handX,handHeight,C.skin);
      if(!throwing?.released){
        b(handX-3,handHeight,7,1,C.weight);
        b(handX-3,handHeight-1,2,3,C.weight); b(handX+2,handHeight-1,2,3,C.weight);
      }
    }
    b(-4,15,10,2,C.tee); b(-3,17,8,5,C.tee); b(-3,22,8,2,C.teeDark); b(0,16,1,1,C.trim); b(0,18,1,3,C.trim); b(-2,21,6,1,C.teeDark); b(0,21,2,1,C.weight);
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
    paintCharacter(ctx,index,tossedWeight?{released:true}:null);
  }
  function collectCharacterPixels() {
    const sprite=backing.cloneNode();
    const g=sprite.getContext('2d');
    paintCharacter(g,0);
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
      if(elapsed>=duration){introRaf=0;tossedWeight=true;draw(0);return;}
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
  }
  function updateLabel() {
    const zh=document.documentElement.lang.startsWith('zh');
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
    finishIntro();
    tossedWeight=false;
    const now=performance.now();
    cadence=Math.max(90,Math.min(330,now-lastTap));
    lastTap=now;
    pending.push(selected);
    if(raf) return;
    move=pending[0];
    phase=reduced.matches?0:.15;
    setPose(reduced.matches?3:1);
    previousTick=now;
    raf=requestAnimationFrame(tick);
  });
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){playIntro();return;}
    if(introRaf)finishIntro();
    cancelAnimationFrame(raf);
    pending.length=0;
    raf=0;
    setPose(0);
  });
  new MutationObserver(updateLabel).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  reduced.addEventListener('change',event=>{if(event.matches)finishIntro();});
  updateLabel(); draw(0); board.hidden=false; board.closest('.hero-copy').classList.add('led-ready');
  if(reduced.matches)introPending=false;
  playIntro();
}
