const board = document.querySelector('#hero-led');
const canvas = board?.querySelector('canvas');
const ctx = canvas?.getContext('2d', { alpha: false });

if (ctx) {
  const W = 106, H = 36, S = 4;
  const C = { bg: '#211831', dim: '#302442', low: '#534365', title: '#dfbef8', shade: '#8b67b3',
    skin: '#bef4e7', deep: '#6cc7bf', tee: '#a18ad8', teeDark: '#7661a9', shoe: '#e4d1f4', weight: '#eec582' };
  const glyphs = [
    ['1','0','1','1','1','1','1'], ['000','000','000','111','000','000','000'],
    ['01110','11001','11000','11011','11001','11001','01110'],
    ['11011','11011','01010','01110','00100','00100','00100'],
    ['1100011','1110111','1111111','1101011','1100011','1100011','1100011'],
  ];
  const button = board.querySelector('.led-lifter');
  const toggle = board.querySelector('.led-motion');
  const status = board.querySelector('.led-status');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const spriteFrames = [
    [[7,23],[5,19],[7,15],[8,13],[7,15],[5,19]],
    [[7,15],[9,10],[10,5],[10,4],[10,5],[9,10]],
    [[8,13],[9,12],[9,12],[8,13]],
  ];
  let mode = 0, frame = -1, motion = !reduced.matches, visible = true, timer;
  const backing = document.createElement('canvas');
  backing.width = W * S; backing.height = H * S;
  const base = backing.getContext('2d');
  const px = (g, x, y, color) => { g.fillStyle = color; g.fillRect(x*S, y*S, S-1, S-1); };
  function block(g, x, y, width, height, color) {
    for (let j=0; j<height; j++) for (let i=0; i<width; i++) px(g,x+i,y+j,color);
  }
  function line(x,y,x2,y2,color,thickness = 2) {
    const n=Math.max(Math.abs(x2-x),Math.abs(y2-y),1);
    for(let i=0;i<=n;i++) block(ctx,Math.round(x+(x2-x)*i/n),Math.round(y+(y2-y)*i/n),thickness,thickness,color);
  }
  function letter(glyph,x,y,color) {
    glyph.forEach((row, iy) => [...row].forEach((cell,ix) => {
      if(cell==='1') block(base,x+ix*2,y+iy*2,2,2,color);
    }));
  }
  base.fillStyle = C.bg; base.fillRect(0,0,W*S,H*S);
  block(base,0,0,W,H,C.dim);
  let x=7;
  for(const [i, glyph] of glyphs.entries()) {
    letter(glyph,x+1,13,C.shade); letter(glyph,x,12,C.title);
    x += glyph[0].length*2+(i===0?3:2);
  }
  block(base,7,29,44,1,C.low); block(base,7,29,16,1,C.shade);
  for(let i=0;i<3;i++) px(base,8+i*3,6,i===0?C.deep:C.low);
  block(base,64,6,1,24,C.low); block(base,73,31,25,1,C.low);

  function draw(index = 0) {
    ctx.drawImage(backing,0,0);
    const X=85,Y=3;
    const b=(x,y,w,h,c)=>block(ctx,X+x,Y+y,w,h,c);
    const l=(x,y,x2,y2,c)=>line(X+x,Y+y,X+x2,Y+y2,c);
    const [side, handY] = spriteFrames[mode][index % spriteFrames[mode].length];
    b(-3,6,7,1,C.deep); b(-4,7,9,6,C.skin); b(-2,13,5,2,C.deep);
    b(-2,9,1,1,C.bg); b(2,9,1,1,C.bg); b(0,11,2,1,C.deep);
    l(-3,22,-4,26,C.teeDark); l(3,22,4,26,C.teeDark);
    b(-6,26,5,2,C.shoe); b(3,26,5,2,C.shoe);
    for(const s of [-1,1]) {
      const elbowX=s*(mode===0?7:8), elbowY=mode===1?14:19, handX=s*side;
      l(s*4,15,elbowX,elbowY,C.deep); l(elbowX,elbowY,handX,handY,C.skin);
      if(mode!==2) {
        b(handX-3,handY,7,1,C.weight);
        b(handX-3,handY-1,2,3,C.weight); b(handX+2,handY-1,2,3,C.weight);
      } else { b(handX,handY-1,2,2,C.skin); }
    }
    b(-4,15,10,2,C.tee); b(-3,17,8,5,C.tee); b(-3,22,8,2,C.teeDark); b(0,16,2,5,C.shoe);
    if(mode===2) {
      for (const [sx,sy] of [[-11,7],[11,6],[0,index%2?1:0]]) {
        b(sx-1,sy,3,1,C.weight); b(sx,sy-1,1,3,C.weight);
      }
    }
  }
  function schedule() {
    clearInterval(timer);
    if(!motion || !visible || document.hidden) return;
    timer=setInterval(()=>{frame=(frame+1)%spriteFrames[mode].length;draw(frame);},mode===2?450:220);
  }
  function setMotion(value) {
    motion=value; toggle.setAttribute('aria-pressed',String(!motion)); schedule();
  }
  function updateLabel() {
    const zh=document.documentElement.lang.startsWith('zh');
    button.setAttribute('aria-label',zh?'切換像素小人的動作':'Change the pixel lifter’s move');
    toggle.setAttribute('aria-label',zh?'暫停動畫':'Pause animation');
  }
  button.addEventListener('click',()=>{
    mode=(mode+1)%spriteFrames.length;
    frame=mode===2?0:2;
    draw(frame); schedule();
    const zh=document.documentElement.lang.startsWith('zh');
    status.textContent=(zh?['啞鈴彎舉','啞鈴肩推','小人秀肌肉']:['Dumbbell curls','Overhead press','Victory flex'])[mode];
  });
  toggle.addEventListener('click',()=>setMotion(!motion));
  reduced.addEventListener('change',event=>setMotion(!event.matches));
  document.addEventListener('visibilitychange',schedule);
  if('IntersectionObserver' in window) new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(board);
  new MutationObserver(updateLabel).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  updateLabel(); draw(0); board.hidden=false; board.closest('.hero-copy').classList.add('led-ready'); setMotion(motion);
}
