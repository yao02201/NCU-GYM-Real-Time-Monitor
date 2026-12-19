import {hasDailyData, coverage, OPEN, CLOSE, weekday, clock, mean, cleanPoints, analyze, segments, filterInactive, dateRangeForPreset} from './analysis.mjs?v=20261211-fast-live';
import {language, locale, weekdayNames, t, setLanguage, archiveSummary} from './i18n.mjs?v=20261212-filter-order';
import {composeChartSVG} from './chart_export.mjs?v=20261211-fast-live';
import {LiveClient} from './live.mjs?v=20261211-stable-live';

import {forecastPeriods, englishWeather} from './weather.mjs?v=20261211-ncu-weather';

const $ = id => document.getElementById(id);
const COLORS = ['#9E3F55','#B65A31','#907014','#397552','#32788D','#484C9C','#83518C'];
const MINIMUM_SAMPLE_DAYS = 1;
const cache = new Map();
let manifest, result, selectedDay, dayState, selectedRows = [], currentDays = [], rangeToken = 0, dayToken = 0, liveBusy = false, lastLive, activeHeatWeekday = 0;
const liveClient=new LiveClient();
let archiveBusy=false;
const formatNumber = value => new Intl.NumberFormat(locale()).format(value);
const dateLabel = date => new Date(`${date}T00:00:00Z`).toLocaleDateString(locale(), {timeZone:'UTC', weekday:'long', year:'numeric', month:'short', day:'numeric'});
const formatStamp = stamp => new Date(stamp).toLocaleString(language==='zh'?'zh-TW':'en-GB',{timeZone:'Asia/Taipei',hour12:false});
const taipeiNow = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
const visible = new Set([weekday(taipeiNow())]);
const formatCoverage = value => value===null?'—':new Intl.NumberFormat(locale(),{style:'percent',maximumFractionDigits:1,minimumFractionDigits:value>0&&value<.01?1:0}).format(value);
const selectedCoverage=(days,from,to,alreadyFiltered=false)=>{
  const nowParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).split(':').map(Number);
  return formatCoverage(coverage(days,from,to,taipeiNow(),nowParts[0]*3600+nowParts[1]*60,!alreadyFiltered&&$('exclude-inactive').checked));
};
const workoutMinutes = () => Number($('workout-time').value);
const workoutArgs = (minutes = workoutMinutes()) => ({limit:$('threshold').value,minutes,hours:minutes/60,denseSamples:45*minutes/60,sparseSamples:10*minutes/60});
function renderWorkoutCopy() {
  const args = workoutArgs();
  for(const key of ['heatSubtitle','comfortRule','samplingMethod'])
    document.querySelectorAll(`[data-i18n="${key}"]`).forEach(node=>{node.textContent=t(key,args);});
  $('heat-chart').setAttribute('aria-label',t('heatLabel',args));
}
const text = (tag, value, className) => {const el = document.createElement(tag); el.textContent = value; if (className) el.className = className; return el;};
function svgNode(tag, attrs = {}, value) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, val] of Object.entries(attrs)) el.setAttribute(name, val);
  if (value !== undefined) el.textContent = value;
  return el;
}
function makeSVG(container, width, height, title) {
  const svg = svgNode('svg', {xmlns:'http://www.w3.org/2000/svg', viewBox:`0 0 ${width} ${height}`, role:'img', 'aria-label':title});
  svg.append(svgNode('title', {}, title));
  container.replaceChildren(svg);
  return svg;
}
function emptyChart(id, message) {$(id).replaceChildren(text('div', message, 'empty-chart'));}
function tip(target, value) {
  target.append(svgNode('title', {}, value));
  const show = event => {
    const tooltip = $('tooltip'); tooltip.textContent = value; tooltip.hidden = false;
    const rect = target.getBoundingClientRect();
    const x = event.clientX ?? rect.x + rect.width / 2, y = event.clientY ?? rect.y + rect.height;
    tooltip.style.left = `${Math.max(8, Math.min(x + 14, innerWidth - tooltip.offsetWidth - 10))}px`;
    tooltip.style.top = `${Math.max(8, Math.min(y + 16, innerHeight - tooltip.offsetHeight - 10))}px`;
  };
  target.addEventListener('pointerenter', show); target.addEventListener('pointermove', show); target.addEventListener('focus', show);
  target.addEventListener('pointerleave', hideTip); target.addEventListener('blur', hideTip);
}
function hideTip() {$('tooltip').hidden = true;}
function lineChart(id, series, title, area = false, bands = []) {
  const container = $(id), threshold = Number($('threshold').value);
  const rows = series.flatMap(s => s.points);
  if (!rows.length && !bands.length) {emptyChart(id, t('noReadings')); return;}
  const width = container.clientWidth || 280, compact = width < 440, height = compact ? 232 : 300;
  const pad = {left:compact?34:46, right:compact?12:25, top:32, bottom:35};
  const yMax = Math.max(40, Math.ceil(Math.max(threshold, ...rows.map(p => Math.max(p[1],p[4]??0))) / 10) * 10 + 10);
  const x = t => pad.left + (t - OPEN) / (CLOSE - OPEN) * (width - pad.left - pad.right);
  const y = n => height - pad.bottom - n / yMax * (height - pad.top - pad.bottom);
  const svg = makeSVG(container, width, height, title);
  for(const [start,end] of bands) {
    const band=svgNode('rect',{x:x(start),y:pad.top,width:Math.max(1,x(end)-x(start)),height:height-pad.bottom-pad.top,fill:'#ece9f0',opacity:.8});
    tip(band,`${t('suspectedInactive')} · ${clock(start)}–${clock(end)}`);svg.append(band);
  }
  svg.append(svgNode('text', {x:pad.left, y:16, class:'axis-title'}, t('people')));
  const step = yMax <= 80 ? 20 : Math.ceil(yMax / 4 / 10) * 10;
  for (let tick = 0; tick <= yMax; tick += step) {
    svg.append(svgNode('line', {x1:pad.left, x2:width-pad.right, y1:y(tick), y2:y(tick), class:'axis-grid'}));
    svg.append(svgNode('text', {x:pad.left-9, y:y(tick)+5, 'text-anchor':'end'}, tick));
  }
  const labelWidth = compact ? 34 : 42, every = width < 325 ? 10800 : width < 650 ? 7200 : 3600;
  const ticks = [OPEN];
  let lastRight = x(OPEN) + labelWidth;
  for (let tick = OPEN + every; tick < CLOSE; tick += every) {
    const center = x(tick);
    if (center-labelWidth/2 < lastRight+7 || center+labelWidth/2 > x(CLOSE)-labelWidth-7) continue;
    ticks.push(tick); lastRight = center+labelWidth/2;
  }
  ticks.push(CLOSE);
  for (const tick of ticks) svg.append(svgNode('text',{x:x(tick),y:height-10,class:'time-tick','text-anchor':tick===OPEN?'start':tick===CLOSE?'end':'middle'},clock(tick)));
  svg.append(svgNode('line', {x1:pad.left,x2:width-pad.right,y1:y(threshold),y2:y(threshold),stroke:'#688a79','stroke-dasharray':'5 4','stroke-width':1.4}));
  svg.append(svgNode('text', {x:width-pad.right,y:compact?16:Math.max(pad.top+12,y(threshold)-7),'text-anchor':'end',class:'comfort-label'}, t('comfortLine',{limit:threshold})));
  for (const item of series) {
    for (const chunk of segments(item.points.filter(p=>p[3]!==null&&p[3]!==undefined),item.maxGap??390)) {
      if (chunk.length<2) continue;
      const top=chunk.map((p,i)=>[i?'L':'M',x(p[0]),y(p[4])].join(' ')).join(' ');
      const bottom=[...chunk].reverse().map(p=>['L',x(p[0]),y(p[3])].join(' ')).join(' ');
      svg.append(svgNode('path',{d:top+' '+bottom+' Z',fill:item.color,opacity:.13,'class':'uncertainty-band','pointer-events':'none'}));
    }
  }
  for (const item of series) {
    for (const chunk of segments(item.points, item.maxGap ?? 390)) {
      const path = chunk.map((p,i) => `${i?'L':'M'}${x(p[0]).toFixed(2)},${y(p[1]).toFixed(2)}`).join(' ');
      if (area && chunk.length > 1) svg.append(svgNode('path', {d:`${path} L${x(chunk.at(-1)[0])},${y(0)} L${x(chunk[0][0])},${y(0)} Z`,fill:item.color,opacity:.11}));
      svg.append(svgNode('path', {d:path,fill:'none',stroke:item.color,'stroke-width':2.2,'stroke-linejoin':'round','stroke-linecap':'round'}));
      if (chunk.length===1) svg.append(svgNode('circle', {cx:x(chunk[0][0]),cy:y(chunk[0][1]),r:compact?4:3,fill:item.color}));
      chunk.forEach(point => {
        const hit = svgNode('circle', {cx:x(point[0]),cy:y(point[1]),r:5,class:'hit-point',style:`--series:${item.color}`});
        if (compact && area) hit.setAttribute('pointer-events','none');
        else tip(hit, `${item.label} · ${clock(point[0])}\n${point[1].toFixed(area?0:1)} ${t('people')}${point[2] ? ` · ${t('sampleDays',{days:point[2]})}` : ''}`);
        svg.append(hit);
      });
    }
  }
  if (area && rows.length > 1) {
    const readout = $('day-reading'), guide=svgNode('line',{class:'reading-guide',y1:pad.top,y2:height-pad.bottom,'pointer-events':'none'});
    const marker=svgNode('circle',{r:5,fill:series[0].color,stroke:'#fff','stroke-width':2,'pointer-events':'none'});
    svg.addEventListener('click', event=>{
      const rect=svg.getBoundingClientRect(), localX=(event.clientX-rect.left)*width/rect.width;
      if(localX < pad.left-8 || localX > width-pad.right+8)return;
      const nearest=rows.reduce((best, point)=>Math.abs(x(point[0])-localX)<Math.abs(x(best[0])-localX)?point:best);
      // Do not imply that an unrecorded time has a value.
      if(Math.abs(x(nearest[0])-localX)>22){guide.remove();marker.remove();readout.textContent=t('noReadingHere');return;}
      guide.setAttribute('x1',x(nearest[0]));guide.setAttribute('x2',x(nearest[0]));
      marker.setAttribute('cx',x(nearest[0]));marker.setAttribute('cy',y(nearest[1]));
      svg.append(guide,marker);
      readout.textContent=t('snapshotValue',{time:clock(nearest[0]),count:formatNumber(nearest[1])});
    });
  }

}
function renderAverage() {
  if (!result) return;
  const showBand=$('uncertainty').checked;
  $('average-comfort-label').textContent=t('comfortLine',{limit:$('threshold').value});
  const series = result.curves.map((curve,i) => ({label:weekdayNames()[i], color:COLORS[i], maxGap:600, points:visible.has(i)?curve.map(p => [p.time,p.value,p.days,showBand?p.p16:null,showBand?p.p84:null]):[]}));
  lineChart('average-chart', series, t('averageTitle'));
}
function heatColor(value) {
  const stops = [[240,192,203],[239,227,184],[61,144,122]];
  const a = value<.5?stops[0]:stops[1], b = value<.5?stops[1]:stops[2], t = value<.5?value*2:(value-.5)*2;
  return `rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')})`;
}
function heatMessage(cell) {
  return `${weekdayNames()[cell.weekday]} · ${clock(cell.start)}–${clock(cell.start+result.durationMinutes*60)}\n${cell.probability===null?t('notEnough'):t('comfortable',{percent:Math.round(cell.probability*100)})} · ${t('sampleDays',{days:cell.days})}${cell.sparseDays?t('sparseDays',{days:cell.sparseDays}):''}`;
}
let heatAnchor=null;
const heatMotion=matchMedia('(prefers-reduced-motion: reduce)');
function closeMobileHeatPopover() {
  if(!heatAnchor)return;
  heatAnchor.setAttribute('aria-pressed','false');
  heatAnchor=null;
  $('mobile-heat-popover').hidden=true;
}
function placeMobileHeatPopover() {
  if(!heatAnchor)return;
  const popup=$('mobile-heat-popover'), r=heatAnchor.getBoundingClientRect(), pad=12, gap=8;
  if(!heatAnchor.isConnected||r.width===0||r.bottom<0||r.top>innerHeight){closeMobileHeatPopover();return;}
  const left=Math.max(pad,Math.min(r.left+r.width/2-popup.offsetWidth/2,document.documentElement.clientWidth-popup.offsetWidth-pad));
  const above=r.top-popup.offsetHeight-gap, below=r.bottom+gap;
  const maxTop=innerHeight-popup.offsetHeight-pad;
  const y=above>=pad?above:below<=maxTop?below:Math.max(pad,Math.min(maxTop,above));
  popup.style.left=left+'px';popup.style.top=y+'px';
}
function showMobileHeatPopover(button,heading,rows) {
  if(button===heatAnchor){closeMobileHeatPopover();return;}
  closeMobileHeatPopover();
  const popup=$('mobile-heat-popover');
  heatAnchor=button;
  button.setAttribute('aria-pressed','true');
  popup.replaceChildren(text('strong',heading),...rows.map(row=>text('span',row)));
  popup.hidden=false;
  placeMobileHeatPopover();
  if(!heatMotion.matches&&heatAnchor){
    popup.getAnimations().forEach(animation=>animation.cancel());
    popup.animate([{opacity:0,transform:'translateY(4px) scale(.98)'},{opacity:1,transform:'translateY(0) scale(1)'}],{duration:155,easing:'ease-out'});
  }
}
document.addEventListener('pointerdown',event=>{if(heatAnchor&&!event.target.closest('.heat-mobile-cell'))closeMobileHeatPopover();});
document.addEventListener('keydown',event=>{if(event.key==='Escape')closeMobileHeatPopover();});
window.addEventListener('scroll',placeMobileHeatPopover,{passive:true});
window.addEventListener('resize',placeMobileHeatPopover,{passive:true});
function chooseHeatWeekday(index) {
  activeHeatWeekday=index;
  renderMobileHeatmap();
}
function renderMobileHeatmap() {
  closeMobileHeatPopover();
  if(!result)return;
  $('heat-weekdays').replaceChildren(...weekdayNames().map((name,index)=>{
    const button=text('button',name);button.type='button';button.setAttribute('aria-pressed',String(index===activeHeatWeekday));
    button.addEventListener('click',()=>chooseHeatWeekday(index));return button;
  }));
  for(const [i,row] of [...$('best-hours').rows].entries()){
    row.classList.toggle('is-selected',i===activeHeatWeekday);
    row.querySelector('button').setAttribute('aria-pressed',String(i===activeHeatWeekday));
  }
  const best=result.best[activeHeatWeekday], bestLine=$('heat-mobile-best');
  bestLine.hidden=false;
  bestLine.textContent=best?t('bestForDay',{weekday:weekdayNames()[activeHeatWeekday],time:clock(best.start)}):t('noBestForDay',{weekday:weekdayNames()[activeHeatWeekday]});
  const grid=$('heat-mobile-cells'), nodes=[text('div','')];
  for(let minute=0;minute<60;minute+=10)nodes.push(text('div',':'+String(minute).padStart(2,'0'),'heat-grid-heading'));
  const byHour=new Map();
  for(const cell of result.heatmap[activeHeatWeekday]) {
    const hour=Math.floor(cell.start/3600), minute=Math.floor(cell.start%3600/600);
    if(!byHour.has(hour))byHour.set(hour,new Map());
    byHour.get(hour).set(minute,cell);
  }
  for(const [hour, cells] of byHour){
    nodes.push(text('div',String(hour).padStart(2,'0')+(language==='zh'?' 時':' h'),'heat-grid-heading'));
    for(let i=0;i<6;i++){
      const cell=cells.get(i);
      if(!cell){nodes.push(text('div',''));continue;}
      const button=text('button','','heat-mobile-cell'), value=cell.probability, message=heatMessage(cell);
      button.type='button';button.style.setProperty('--cell',value===null?'#eeedf2':heatColor(value));button.classList.toggle('dark-cell',value!==null&&value>.76);
      const isBest=best?.start===cell.start;
      const rounded=Number.isFinite(cell.average)?Math.round(cell.average):null;
      const expected=rounded===null?t('expectedOccupancyUnknown'):t(rounded===1?'expectedOccupancyOne':'expectedOccupancy',{count:formatNumber(rounded)});
      const probability=value===null?t('notEnough'):t('comfortable',{percent:Math.round(value*100)});
      const samples=t(cell.days===1?'sampleDayOne':'sampleDays',{days:formatNumber(cell.days)});
      button.classList.toggle('best-cell',isBest);
      button.setAttribute('aria-label',message+' · '+expected+(isBest?' · '+t('bestHour'):''));button.setAttribute('aria-pressed','false');
      if(isBest){const star=text('span','★','cell-star');star.setAttribute('aria-hidden','true');button.append(star);}
      button.append(text('strong',value===null?'—':String(Math.round(value*100))+'%'));
      button.addEventListener('click',()=>showMobileHeatPopover(button,message.split('\n')[0],[expected,probability,samples]));
      nodes.push(button);
    }
  }
  grid.replaceChildren(...nodes);
}
function renderHeatmap() {
  if (!result) return;
  $('heat-detail').hidden=true;
  $('heat-detail').textContent='';
  const width = Math.max(850, $('heat-chart').clientWidth), height=286, left=48, right=6, top=8, bottom=44;
  const cellWidth=(width-left-right)/result.starts.length, cellHeight=(height-top-bottom)/7;
  const svg = makeSVG($('heat-chart'),width,height,t('heatLabel',workoutArgs(result.durationMinutes)));
  result.heatmap.forEach((row,w) => {
    svg.append(svgNode('text',{x:left-10,y:top+w*cellHeight+cellHeight/2+5,'text-anchor':'end'},weekdayNames()[w]));
    row.forEach((cell,i) => {
      const value=cell.probability, message=heatMessage(cell);
      const rect=svgNode('rect',{x:left+i*cellWidth+.7,y:top+w*cellHeight+1.5,width:cellWidth-1.4,height:cellHeight-3,rx:2,fill:value===null?'#eeedf2':heatColor(value),class:'heat-cell',tabindex:0,role:'button','aria-label':message});
      tip(rect,message);
      const select=()=>{$('heat-detail').hidden=false;$('heat-detail').textContent=message.replaceAll('\n',' · ');};
      rect.addEventListener('click',select); rect.addEventListener('focus',select); rect.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});
      svg.append(rect);
      if (result.best[w]?.start===cell.start) svg.append(svgNode('text',{x:left+(i+.5)*cellWidth,y:top+w*cellHeight+cellHeight/2+5,'text-anchor':'middle',style:'font-size:14px;fill:#fff;stroke:#523670;stroke-width:.4px;pointer-events:none'},'★'));
    });
  });
  for (let hour=9;hour<=Math.floor(result.starts.at(-1)/3600);hour++) {
    const index=(hour-9)*6;
    svg.append(svgNode('text',{x:left+(index+.5)*cellWidth,y:height-bottom+23,'text-anchor':'middle'},`${String(hour).padStart(2,'0')}:00`));
  }
  svg.append(svgNode('text',{x:width/2,y:height-1,'text-anchor':'middle',class:'axis-title'},t('workoutStart',workoutArgs(result.durationMinutes))));
  const occupancyFormat=new Intl.NumberFormat(locale(),{maximumFractionDigits:1});
  const number=value=>Number.isFinite(value)?occupancyFormat.format(value):'—';
  $('best-hours').replaceChildren(...result.best.map((best,w)=>{
    const row=text('tr',''), label=text('th',''), el=text('button',weekdayNames()[w],'best-day-button');
    label.scope='row';
    el.type='button';
    el.setAttribute('aria-pressed',String(w===activeHeatWeekday));
    if(!best)el.setAttribute('aria-label',t('noBestForDay',{weekday:weekdayNames()[w]}));
    label.append(el);
    row.append(label,text('td',best?clock(best.start):'—','best-start'),text('td',number(best?.average)),
      text('td',number(best?.deviation)),text('td',formatNumber(best?.days??0)));
    row.addEventListener('click',()=>chooseHeatWeekday(w));
    return row;
  }));
  renderMobileHeatmap();
}
async function getDay(date) {
  if (!cache.has(date)) {
    cache.set(date,fetch(`data/days/${date}.json`,{cache:'no-cache'}).then(response=>{if(!response.ok)throw new Error(`Could not load ${date}`);return response.json();}).then(day=>{if(day.date!==date)throw new Error('Mismatched date');return {date,points:cleanPoints(day.points)};}).catch(error=>{cache.delete(date);throw error;}));
  }
  return cache.get(date);
}
async function loadDays(dates) {
  const loaded=[]; let position=0;
  await Promise.all(Array.from({length:Math.min(8,dates.length)},async()=>{while(position<dates.length){const date=dates[position++];loaded.push(await getDay(date));}}));
  return loaded.sort((a,b)=>a.date.localeCompare(b.date));
}
async function updateRange() {
  if (!manifest) return;
  const token=++rangeToken, from=$('date-from').value, to=$('date-to').value;
  $('notice').classList.remove('error','excluded-only');
  $('notice-excluded').textContent='';
  if (!$('filters').checkValidity() || !from || !to || from>to) {
    $('notice').textContent=t('invalidRange');
    $('notice').classList.add('error'); $('download-range').disabled=true; return;
  }
  const dates=manifest.days.filter(d=>d.date>=from&&d.date<=to).map(d=>d.date);
  $('notice').textContent=t('loadingDays',{days:dates.length}); $('download-range').disabled=true;
  $('explore').setAttribute('aria-busy','true');
  try {
    const days=await loadDays(dates);
    if(token!==rangeToken)return;
    currentDays=days;
    result=analyze(days,Number($('threshold').value),MINIMUM_SAMPLE_DAYS,$('include-sparse').checked,$('exclude-inactive').checked,workoutMinutes());
    $('stat-days').textContent=formatNumber(days.length);
    $('stat-readings').textContent=formatNumber(result.observations);
    $('stat-coverage').textContent=selectedCoverage(days,from,to);
    const notes=[];
    if(!dates.length)notes.push(t('noRange'));
    else if(result.best.every(v=>!v))notes.push(t('noHours'));
    const excluded=result.excluded?t('excludedSummary',{count:formatNumber(result.excluded)}):'';
    const notice=$('notice');
    notice.textContent=notes.join(' · ');
    if(excluded)notice.append(text('span',(notes.length?' · ':'')+excluded,'excluded-inline'));
    notice.classList.toggle('excluded-only',Boolean(excluded&&!notes.length));
    $('notice-excluded').textContent=excluded;
    renderWorkoutCopy();
    renderHeatmap(); renderAverage(); renderDailyChart();
    $('download-range').disabled=!days.length;
  } catch(error) {
    if(token!==rangeToken)return;
    $('notice').classList.remove('excluded-only');
    $('notice-excluded').textContent='';
    $('notice').textContent=t('historyError');
    $('notice').classList.add('error');
  } finally {if(token===rangeToken)$('explore').setAttribute('aria-busy','false');}
}
function renderCalendar() {
  if(!manifest)return;
  const month=$('calendar-month').value;
  if(!/^\d{4}-\d{2}$/.test(month))return;
  const days=new Map(manifest.days.map(d=>[d.date,d])), count=new Date(`${month}-01T00:00:00Z`);
  count.setUTCMonth(count.getUTCMonth()+1);count.setUTCDate(0);
  const nodes=Array.from({length:weekday(`${month}-01`)},()=>text('span',''));
  for(let i=1;i<=count.getUTCDate();i++) {
    const date=`${month}-${String(i).padStart(2,'0')}`, day=days.get(date), button=text('button',i);
    button.type='button';button.disabled=!day;button.classList.toggle('recorded',!!day);button.classList.toggle('today',date===taipeiNow());button.setAttribute('aria-pressed',String(date===selectedDay));
    if(date===taipeiNow())button.setAttribute('aria-current','date');
    button.setAttribute('aria-label',`${dateLabel(date)} · ${day?t('sampleReadings',{count:day.samples}):t('noRecords')}`);
    if(day)button.title=`${t('sampleReadings',{count:day.samples})}`;
    button.addEventListener('click',()=>selectDay(date));nodes.push(button);
  }
  $('calendar').replaceChildren(...nodes);
  document.querySelector('.calendar-weekdays').replaceChildren(...(language==='zh'?['一','二','三','四','五','六','日']:['M','T','W','T','F','S','S']).map(value=>text('span',value)));
  $('previous-month').disabled=month<=manifest.days[0].date.slice(0,7);
  $('next-month').disabled=month>=manifest.days.at(-1).date.slice(0,7);
}
async function selectDay(date) {
  const token=++dayToken;selectedDay=date;selectedRows=[];dayState='pending';renderCalendar();
  $('selected-date').textContent=dateLabel(date);$('day-detail').textContent=t('dayLoading');$('day-stats').replaceChildren();$('day-reading').hidden=true;
  emptyChart('daily-chart',t('loading'));
  try {
    const day=await getDay(date);if(token!==dayToken)return;
    selectedRows=day.points.filter(([t])=>t>=OPEN&&t<CLOSE);dayState='ready';renderDailyChart();
  } catch(error) {if(token===dayToken){selectedRows=[];dayState='error';emptyChart('daily-chart',t('dayError'));$('day-detail').textContent=t('dayError');}}
}
function renderDailyChart() {
  if(!selectedDay)return;
  $('selected-date').textContent=dateLabel(selectedDay);
  if (dayState!=='ready') {
    emptyChart('daily-chart',t(dayState==='error'?'dayError':'loading'));
    $('day-detail').textContent=t(dayState==='error'?'dayError':'dayLoading');
    return;
  }
  const filtered=filterInactive(selectedRows,$('exclude-inactive').checked), points=filtered.points;
  const bands=$('exclude-inactive').checked?filtered.intervals:[];
  const readout=$('day-reading');
  readout.hidden=points.length<2;
  readout.textContent=readout.hidden?'':t('dailyTapHint');
  $('day-stats').hidden=points.length<2;
  if(points.length<2){
    $('day-stats').replaceChildren();
    emptyChart('daily-chart',t('noReadings'));
    $('day-detail').textContent=t('noRecords');
    return;
  }
  lineChart('daily-chart',[{label:selectedDay,color:'#b75d8a',points}],t('dailyChartTitle',{date:selectedDay}),true,bands);
  const values=points.map(p=>p[1]);
  const makeStat=(label,val)=>{const span=text('span','');span.append(text('strong',val),text('span',label,'day-stat-label'));return span;};
  $('day-stats').replaceChildren(makeStat(t('avg'),mean(values).toFixed(1)),makeStat(t('peak'),Math.max(...values)),makeStat(t('dataCoverage'),selectedCoverage([{date:selectedDay,points}],selectedDay,selectedDay,true)));
  $('day-detail').textContent=selectedDay===taipeiNow()?t('todayCoverage',{time:clock(selectedRows.at(-1)[0])}):'';
  if(filtered.excluded)$('day-detail').textContent+=` ${t('excludedSummary',{count:formatNumber(filtered.excluded)})} ${t('rawRetained')}`;
}
function moveMonth(direction) {
  const date=new Date(`${$('calendar-month').value}-01T00:00:00Z`);date.setUTCMonth(date.getUTCMonth()+direction);
  $('calendar-month').value=date.toISOString().slice(0,7);renderCalendar();
}
function preset(value) {
  const range=dateRangeForPreset(manifest.days[0].date,manifest.days.at(-1).date,taipeiNow(),value);
  $('date-from').value=range.from;
  $('date-to').value=range.to;
  document.querySelectorAll('[data-range]').forEach(button=>button.classList.toggle('active',button.dataset.range===String(value)));
  updateRange();
}
function download(name,contents,type) {
  const url=URL.createObjectURL(new Blob([contents],{type})), anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function renderArchiveSummary() {
  if(!manifest)return;
  $('archive-span').textContent=archiveSummary(manifest.days[0].date,manifest.days.at(-1).date,manifest.days.length);
}
function refreshIndex(fresh) {
  if(!Array.isArray(fresh.days)||!fresh.days.length||fresh.version!==1||fresh.generated_at===manifest.generated_at)return;
  fresh.days=fresh.days.filter(hasDailyData).sort((a,b)=>a.date.localeCompare(b.date));
  if(!fresh.days.length)return;
  const last=fresh.days.at(-1).date;
  const previousDays=new Map(manifest.days.map(day=>[day.date,day.samples]));
  const changed=new Set(fresh.days.filter(day=>previousDays.get(day.date)!==day.samples).map(day=>day.date));
  changed.add(last);
  manifest=fresh;
  for(const date of changed)cache.delete(date);
  renderArchiveSummary();
  for(const id of ['date-from','date-to'])$(id).max=[last,taipeiNow()].sort().at(-1);
  $('calendar-month').max=last.slice(0,7);renderCalendar();
  if(changed.has(selectedDay))selectDay(selectedDay);
  updateRange();
}
function renderLive() {
  if(!lastLive)return;
  const {count,liveFetched,status,stamp,recent,sourceWarning,offline}=lastLive;
  const valid=Number.isInteger(count)&&count>=0&&count<=500;
  $('live-count').textContent=valid?count:'—';
  const badge=$('live-badge');
  badge.hidden=!offline&&status==='closed';
  badge.textContent=badge.hidden?'':t(offline?'offline':liveFetched?'sourceFetched':valid?'snapshot':'unavailable');
  $('live-message').textContent=offline?t('liveError'):valid?(count<=30?t('gymTime'):''):status==='source_tls_error'?t('tlsError'):liveFetched?t('noCount'):'';
  $('live-message').hidden=!$('live-message').textContent;
  $('live-time').textContent=stamp?`${t(liveFetched?'fetched':'lastChecked')} ${formatStamp(stamp)} · ${language==='zh'?'台北時間':'Taipei'}${!recent&&!liveFetched?` · ${t('stale')}`:''}`:t('noSnapshot');
  $('live-time').title=sourceWarning?t('sourceFallback'):'';
}
async function refreshLive() {
  if(liveBusy)return;
  liveBusy=true;$('refresh-live').disabled=true;
  try {
    await liveClient.refresh(reading=>{lastLive=reading;renderLive();});
  } catch {
    lastLive={offline:true};renderLive();
  } finally {liveBusy=false;$('refresh-live').disabled=false;}
}
function renderWeekdayLegend() {
  $('weekday-legend').replaceChildren(...weekdayNames().map((name,i)=>{
    const button=text('button','');button.type='button';button.setAttribute('aria-pressed',String(visible.has(i)));
    const swatch=text('span','','weekday-swatch');swatch.style.setProperty('--series',COLORS[i]);
    button.append(swatch,document.createTextNode(name));
    button.addEventListener('click',()=>{if(visible.has(i))visible.delete(i);else visible.add(i);button.setAttribute('aria-pressed',String(visible.has(i)));renderAverage();});return button;
  }));
}
function renderFooter() {
  const git=text('a','GitHub');
  git.href='https://github.com/yao02201/NCU-GYM-Real-Time-Monitor';
  const email=text('a','tim0922319290@gmail.com');
  email.href='mailto:tim0922319290@gmail.com';
  $('footer-contribute').replaceChildren(document.createTextNode(t('footerBeforeGit')),git,document.createTextNode(t('footerBetween')),email,document.createTextNode(t('footerAfter')));
}
$('uncertainty').addEventListener('change',renderAverage);
function applyLanguage(value,persist=true) {
  setLanguage(value);document.documentElement.lang=language==='zh'?'zh-Hant':'en';document.title=t('pageTitle');
  $('hero-tagline').hidden=language!=='zh';
  if(persist)try{localStorage.setItem('i-gym-language',language);}catch{}
  document.querySelectorAll('[data-i18n]').forEach(node=>{node.textContent=t(node.dataset.i18n,workoutArgs());});
  document.querySelectorAll('[data-i18n-aria]').forEach(node=>{node.setAttribute('aria-label',t(node.dataset.i18nAria,workoutArgs()));});
  document.querySelectorAll('[data-language]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.language===language)));
  hideTip();renderFooter();renderWeekdayLegend();renderArchiveSummary();renderCalendar();renderDailyChart();renderLive();renderWeather();
  if(manifest)updateRange();
}
async function loadArchive() {
  if(archiveBusy)return;
  archiveBusy=true;
  try {
    const response=await fetch('data/manifest.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error('Archive index unavailable');
    manifest=await response.json();if(!Array.isArray(manifest.days)||!manifest.days.length)throw new Error('No recorded days yet');
    manifest.days=manifest.days.filter(hasDailyData).sort((a,b)=>a.date.localeCompare(b.date));
    if(!manifest.days.length)throw new Error('No days with multiple readings');
    const first=manifest.days[0].date,last=manifest.days.at(-1).date;
    renderArchiveSummary();
    for(const id of ['date-from','date-to']){$(id).min=first;$(id).max=[last,taipeiNow()].sort().at(-1);$(id).disabled=false;}
    $('calendar-month').min=first.slice(0,7);$('calendar-month').max=last.slice(0,7);$('calendar-month').value=last.slice(0,7);$('calendar-month').disabled=false;
    activeHeatWeekday=weekday(taipeiNow());renderWeekdayLegend();
    preset('30');selectDay(last);
  } catch(error) {$('notice').textContent=t('archiveError');$('notice').classList.add('error');$('archive-span').textContent=t('archiveUnavailable');}
  finally {archiveBusy=false;}
}
async function refreshArchive() {
  if(!manifest)return loadArchive();
  if(archiveBusy)return;
  archiveBusy=true;
  try {
    const response=await fetch('data/manifest.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)});
    if(response.ok)refreshIndex(await response.json());
  } catch { /* Keep the loaded history available during a network interruption. */ }
  finally {archiveBusy=false;}
}
let forecast, weatherLoading=true, weatherBusy=false, weatherEffectBoundary;
const weatherTime=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
function syncBackgroundWeather(periods,now){
  clearTimeout(weatherEffectBoundary);
  const current=periods.find(({start,end})=>Date.parse(start)<=now&&now<Date.parse(end));
  const displayed=periods[0];
  const rain=Number.isFinite(displayed?.rain)&&displayed.rain>20;
  const snow=!rain&&Number.isFinite(current?.temp)&&current.temp<20;
  document.body.toggleAttribute('data-rainy-forecast',rain);
  document.body.toggleAttribute('data-cold-enough-to-snow',snow);
  const next=periods.flatMap(({start,end})=>[Date.parse(start),Date.parse(end)])
    .filter(time=>time>now).sort((a,b)=>a-b)[0];
  if(next)weatherEffectBoundary=setTimeout(renderWeather,next-now);
}
function renderWeather(){
  const now=Date.now(), periods=forecastPeriods(forecast,now);
  syncBackgroundWeather(periods,now);
  const district=forecast?.location==='中壢區';
  const source=$('live-weather-source');
  source.href=district?`https://www.cwa.gov.tw/V8/${language==='zh'?'C':'E'}/W/Town/Town.html?TID=68000020`:'https://www.cwa.gov.tw/V8/C/L/AgriM/AgriM.html?PID=M081';
  source.textContent=t(district?'weatherDistrictSource':'weatherSource');
  const period=periods[0], list=$('live-weather-periods'), note=$('live-weather-note');
  list.replaceChildren();
  if(period){
    const {start,end,temp,minTemp,maxTemp,rain,weather,code}=period;
    const timeLabel=stamp=>weatherTime.format(new Date(stamp));
    const li=text('li',''), time=text('time',`${timeLabel(start)}–${timeLabel(end)}`);
    time.dateTime=start;
    li.append(time);
    const temperature=Number.isFinite(temp)
      ?(Number.isFinite(minTemp)&&Number.isFinite(maxTemp)&&minTemp!==maxTemp?`${minTemp}–${maxTemp}°C`:`${temp}°C`)
      :'';
    const condition=weather?(language==='zh'?weather:englishWeather(code,weather)):'';
    if(temperature||condition)li.append(text('span',[temperature,condition].filter(Boolean).join(' · '),'live-weather-temperature'));
    li.append(text(Number.isFinite(rain)?'strong':'span',Number.isFinite(rain)?t('weatherRain',{value:rain}):t('weatherRainUnknown'),'live-weather-rain'));
    list.append(li);
  }
  list.hidden=!period;note.hidden=Boolean(period);
  if(!period)note.textContent=t(weatherLoading?'weatherLoading':'weatherUnavailable');
}
async function updateWeather(){
  if(weatherBusy)return;
  weatherBusy=true;
  try{
    const response=await fetch('data/zhongli-forecast.json',{cache:'no-cache',signal:AbortSignal.timeout(4000)});
    if(response.ok)forecast=await response.json();
  }catch{/* Never delay or interrupt the live count for weather. */}
  finally{weatherLoading=false;weatherBusy=false;renderWeather();}
}
function start() {
  updateWeather();
  setInterval(()=>{if(!document.hidden)updateWeather();},15*60000);
  refreshLive();
  loadArchive();
  setInterval(()=>{if(!document.hidden){refreshLive();refreshArchive();}},60000);
}
$('filters').addEventListener('submit',event=>{event.preventDefault();updateRange();});
$('filters').addEventListener('change',event=>{if(['date-from','date-to'].includes(event.target.id))document.querySelectorAll('[data-range]').forEach(b=>b.classList.remove('active'));updateRange();});
$('include-sparse').addEventListener('change',updateRange);
$('exclude-inactive').addEventListener('change',updateRange);
document.querySelectorAll('[data-language]').forEach(button=>button.addEventListener('click',()=>applyLanguage(button.dataset.language)));
document.querySelectorAll('[data-range]').forEach(button=>button.addEventListener('click',()=>{if(manifest)preset(button.dataset.range);}));
$('previous-month').addEventListener('click',()=>moveMonth(-1));$('next-month').addEventListener('click',()=>moveMonth(1));$('calendar-month').addEventListener('change',renderCalendar);
$('refresh-live').addEventListener('click',refreshLive);
$('download-range').addEventListener('click',()=>{const rows=['timestamp,count'];for(const day of currentDays)for(const [second,count] of day.points)rows.push(`${day.date} ${clock(second)}:${String(second%60).padStart(2,'0')},${count}`);download(`i-gym_${$('date-from').value}_${$('date-to').value}.csv`,rows.join('\r\n'),'text/csv;charset=utf-8');});
document.querySelectorAll('.export').forEach(button=>button.addEventListener('click',()=>{
  const id=button.dataset.chart, source=$(id).querySelector('svg');if(!source)return;
  const svg=source.cloneNode(true), {width,height}=source.viewBox.baseVal;
  svg.setAttribute('width',width);svg.setAttribute('height',height);
  svg.prepend(svgNode('style',{},'text{font-family:Arial,"Microsoft JhengHei",sans-serif;fill:#706676;font-size:14px}.axis-grid{stroke:#eee9f2}.axis-line{stroke:#d9d0e1}.hit-point,.reading-guide{display:none}.time-tick{font-size:12px}.comfort-label{fill:#2d6253}'));
  let title, legend;
  if(id==='heat-chart'){
    title=t('heatTitle');
    legend=[{type:'fill',color:'#eeedf2',label:t('notEnough')},{type:'gradient',label:t('heatScale')},{type:'star',label:t('bestHour')}];
  } else if(id==='average-chart'){
    title=t('averageTitle');
    legend=weekdayNames().flatMap((label,i)=>visible.has(i)?[{label,color:COLORS[i]}]:[]);
    legend.push({type:'dash',color:'#688a79',label:t('comfortLine',{limit:$('threshold').value})});
    if(source.querySelector('.uncertainty-band'))legend.push({type:'fill',color:'#ddd4ed',label:t('uncertainty')});
  } else {
    title=t('dailyChartTitle',{date:selectedDay});
    legend=[{label:dateLabel(selectedDay),color:'#b75d8a'},{type:'dash',color:'#688a79',label:t('comfortLine',{limit:$('threshold').value})}];
    if($('exclude-inactive').checked&&filterInactive(selectedRows).intervals.length)legend.push({type:'fill',color:'#dedde2',label:t('suspectedInactive')});
  }
  const subtitle=id==='daily-chart'?t('sampleReadings',{count:selectedRows.length}):`${$('date-from').value} — ${$('date-to').value} · ${t('comfortLine',{limit:$('threshold').value})}${id==='heat-chart'?` · ${workoutMinutes()} min`:''}`;
  const exported=composeChartSVG({markup:new XMLSerializer().serializeToString(svg),width,height,title,subtitle,legend});
  const date=id==='daily-chart'?selectedDay:`${$('date-from').value}_${$('date-to').value}`;
  download(`i-gym_${id}_${date}.svg`,exported,'image/svg+xml;charset=utf-8');
}));
let resizeTimer, previousWidth;new ResizeObserver(([entry])=>{const width=Math.round(entry.contentRect.width);if(width===previousWidth)return;previousWidth=width;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{hideTip();renderHeatmap();renderAverage();renderDailyChart();},150);}).observe($('explore'));
let initialLanguage='en';try{initialLanguage=localStorage.getItem('i-gym-language')??'en';}catch{}
applyLanguage(initialLanguage,false);start();
