const escapeXML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const labelWidth = value => [...String(value)].reduce((width,c)=>width+(/[^\x00-\x7F]/.test(c)?14:7.5),0);

/** Wrap a chart in a standalone SVG with its own title, context, and legend. */
export function composeChartSVG({markup,width,height,title,subtitle='',legend=[]}) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new RangeError('Invalid chart size');
  const outputWidth=Math.max(720,width+48), contentWidth=outputWidth-48;
  let x=24, y=94;
  const entries=legend.map(item=>{
    const length=38+labelWidth(item.label);
    if(x>24&&x+length>outputWidth-24){x=24;y+=26;}
    const position={...item,x,y};x+=length+20;return position;
  });
  const chartY=(entries.length?y:66)+30, scale=contentWidth/width;
  const outputHeight=Math.ceil(chartY+height*scale+24);
  const markers=entries.map(item=>{
    const color=escapeXML(item.color??'#7956a6'), px=item.x, py=item.y;
    let mark;
    if(item.type==='gradient')mark=`<rect x="${px}" y="${py-10}" width="24" height="11" rx="2" fill="url(#export-heat)"/>`;
    else if(item.type==='star')mark=`<text x="${px+5}" y="${py}" style="font:18px Arial;fill:${color}">★</text>`;
    else if(item.type==='fill')mark=`<rect x="${px}" y="${py-10}" width="24" height="11" rx="2" fill="${color}"/>`;
    else mark=`<line x1="${px}" x2="${px+24}" y1="${py-4}" y2="${py-4}" stroke="${color}" stroke-width="3"${item.type==='dash'?' stroke-dasharray="5 4"':''}/>`;
    return `${mark}<text x="${px+32}" y="${py}" style="font:14px Arial,'Microsoft JhengHei',sans-serif;fill:#504657">${escapeXML(item.label)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${outputWidth}" height="${outputHeight}" viewBox="0 0 ${outputWidth} ${outputHeight}" role="img" aria-label="${escapeXML(title)}"><title>${escapeXML(title)}</title><defs><linearGradient id="export-heat"><stop offset="0" stop-color="#f0c0cb"/><stop offset=".5" stop-color="#efe3b8"/><stop offset="1" stop-color="#3d907a"/></linearGradient></defs><rect width="100%" height="100%" fill="#ffffff"/><text x="24" y="34" style="font:700 23px Arial,'Microsoft JhengHei',sans-serif;fill:#7956a6">${escapeXML(title)}</text><text x="24" y="59" style="font:14px Arial,'Microsoft JhengHei',sans-serif;fill:#706676">${escapeXML(subtitle)}</text>${markers}<g transform="translate(24 ${chartY}) scale(${scale})">${markup}</g></svg>`;
}
