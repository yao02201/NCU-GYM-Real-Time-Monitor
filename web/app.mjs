import {OPEN, CLOSE, STARTS, WEEKDAYS, weekday, clock, mean, quantile, cleanPoints, analyze, segments, parseCountCSV} from './analysis.mjs';

const $ = id => document.getElementById(id);
const COLORS = ['#7956a6', '#c7517e', '#ac7e21', '#307765', '#477daf', '#aa78bc', '#cb754e'];
const cache = new Map(), visible = new Set(WEEKDAYS.map((_, i) => i));
let manifest, result, selectedDay, selectedRows = [], currentDays = [], rangeToken = 0, dayToken = 0, liveBusy = false;
const formatNumber = value => new Intl.NumberFormat('en-US').format(value);
const dateLabel = date => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', {timeZone:'UTC', weekday:'long', year:'numeric', month:'short', day:'numeric'});
const taipeiNow = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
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
function lineChart(id, series, title, area = false) {
  const container = $(id), threshold = Number($('threshold').value);
  const rows = series.flatMap(s => s.points);
  if (!rows.length) {emptyChart(id, 'No readings for this selection. 沒有可繪製的資料。'); return;}
  const width = Math.max(320, container.clientWidth), height = 300;
  const pad = {left:46, right:25, top:32, bottom:46};
  const yMax = Math.max(40, Math.ceil(Math.max(threshold, ...rows.map(p => p[1])) / 10) * 10 + 10);
  const x = t => pad.left + (t - OPEN) / (CLOSE - OPEN) * (width - pad.left - pad.right);
  const y = n => height - pad.bottom - n / yMax * (height - pad.top - pad.bottom);
  const svg = makeSVG(container, width, height, title);
  svg.append(svgNode('text', {x:pad.left, y:16, class:'axis-title'}, 'People'));
  const step = yMax <= 80 ? 20 : Math.ceil(yMax / 4 / 10) * 10;
  for (let tick = 0; tick <= yMax; tick += step) {
    svg.append(svgNode('line', {x1:pad.left, x2:width-pad.right, y1:y(tick), y2:y(tick), class:'axis-grid'}));
    svg.append(svgNode('text', {x:pad.left-9, y:y(tick)+5, 'text-anchor':'end'}, tick));
  }
  const every = width < 600 ? 7200 : 3600;
  const ticks = [];
  for (let tick = OPEN; tick < CLOSE; tick += every) if (x(CLOSE)-x(tick)>70) ticks.push(tick);
  ticks.push(CLOSE);
  for (const tick of ticks) svg.append(svgNode('text', {x:x(tick), y:height-20, 'text-anchor':tick===CLOSE?'end':'middle'}, clock(tick)));
  svg.append(svgNode('line', {x1:pad.left,x2:width-pad.right,y1:y(threshold),y2:y(threshold),stroke:'#688a79','stroke-dasharray':'5 4','stroke-width':1.4}));
  svg.append(svgNode('text', {x:width-pad.right,y:Math.max(pad.top+12,y(threshold)-7),'text-anchor':'end',fill:'#477763'}, `Comfort ≤${threshold}`));
  for (const item of series) {
    for (const chunk of segments(item.points, item.maxGap ?? 390)) {
      const path = chunk.map((p,i) => `${i?'L':'M'}${x(p[0]).toFixed(2)},${y(p[1]).toFixed(2)}`).join(' ');
      if (area && chunk.length > 1) svg.append(svgNode('path', {d:`${path} L${x(chunk.at(-1)[0])},${y(0)} L${x(chunk[0][0])},${y(0)} Z`,fill:item.color,opacity:.11}));
      svg.append(svgNode('path', {d:path,fill:'none',stroke:item.color,'stroke-width':2.2,'stroke-linejoin':'round','stroke-linecap':'round'}));
      if (chunk.length===1) svg.append(svgNode('circle', {cx:x(chunk[0][0]),cy:y(chunk[0][1]),r:2.5,fill:item.color}));
      chunk.forEach(point => {
        const hit = svgNode('circle', {cx:x(point[0]),cy:y(point[1]),r:5,class:'hit-point',style:`--series:${item.color}`});
        tip(hit, `${item.label} · ${clock(point[0])}\n${point[1].toFixed(area?0:1)} people${point[2] ? ` · ${point[2]} sample days` : ''}`);
        svg.append(hit);
      });
    }
  }
}
function renderAverage() {
  if (!result) return;
  const series = result.curves.map((curve,i) => ({label:WEEKDAYS[i], color:COLORS[i], maxGap:600, points:visible.has(i)?curve.map(p => [p.time,p.value,p.days]):[]}));
  lineChart('average-chart', series, 'Average gym occupancy by weekday, equal weight per day');
}
function heatColor(value) {
  const stops = [[240,192,203],[239,227,184],[61,144,122]];
  const a = value<.5?stops[0]:stops[1], b = value<.5?stops[1]:stops[2], t = value<.5?value*2:(value-.5)*2;
  return `rgb(${a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')})`;
}
function renderHeatmap() {
  if (!result) return;
  const width = Math.max(850, $('heat-chart').clientWidth), height=286, left=48, right=6, top=8, bottom=44;
  const cellWidth=(width-left-right)/STARTS.length, cellHeight=(height-top-bottom)/7;
  const svg = makeSVG($('heat-chart'),width,height,'Chance of a comfortable 60-minute workout by weekday and start time');
  result.heatmap.forEach((row,w) => {
    svg.append(svgNode('text',{x:left-10,y:top+w*cellHeight+cellHeight/2+5,'text-anchor':'end'},WEEKDAYS[w]));
    row.forEach((cell,i) => {
      const value=cell.probability, message=`${WEEKDAYS[w]} · ${clock(cell.start)}–${clock(cell.start+3600)}\n${value===null?'Not enough data':`${Math.round(value*100)}% comfortable`} · ${cell.days} sample days${cell.sparseDays?` (${cell.sparseDays} sparse)`:''}`;
      const rect=svgNode('rect',{x:left+i*cellWidth+.7,y:top+w*cellHeight+1.5,width:cellWidth-1.4,height:cellHeight-3,rx:2,fill:value===null?'#eeedf2':heatColor(value),class:'heat-cell',tabindex:0,role:'button','aria-label':message});
      tip(rect,message);
      const select=()=>{$('heat-detail').textContent=message.replaceAll('\n',' · ');};
      rect.addEventListener('click',select); rect.addEventListener('focus',select); rect.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});
      svg.append(rect);
      if (result.best[w]?.start===cell.start) svg.append(svgNode('text',{x:left+(i+.5)*cellWidth,y:top+w*cellHeight+cellHeight/2+5,'text-anchor':'middle',style:'font-size:14px;fill:#fff;stroke:#523670;stroke-width:.4px;pointer-events:none'},'★'));
    });
  });
  for (let hour=9;hour<=19;hour++) {
    const index=(hour-9)*6;
    svg.append(svgNode('text',{x:left+(index+.5)*cellWidth,y:height-bottom+23,'text-anchor':'middle'},`${String(hour).padStart(2,'0')}:00`));
  }
  svg.append(svgNode('text',{x:width/2,y:height-1,'text-anchor':'middle',class:'axis-title'},'Workout start time · 60-minute windows'));
  $('best-hours').replaceChildren(...result.best.map((best,w)=>{
    const el=text('div','', 'best-hour');
    el.append(text('span',WEEKDAYS[w],'weekday'),text('strong',best?clock(best.start):'—'),text('small',best?`${Math.round(best.probability*100)}% · n=${best.days}`:'Not enough data'));
    return el;
  }));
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
  $('notice').classList.remove('error');
  if (!$('filters').checkValidity() || !from || !to || from>to) {
    $('notice').textContent='Choose valid dates (From ≤ To), and a whole-number crowd limit from 0 to 500.';
    $('notice').classList.add('error'); $('download-range').disabled=true; return;
  }
  const dates=manifest.days.filter(d=>d.date>=from&&d.date<=to).map(d=>d.date);
  $('notice').textContent=`Loading ${dates.length} recorded days…`; $('download-range').disabled=true;
  $('explore').setAttribute('aria-busy','true');
  try {
    const days=await loadDays(dates);
    if(token!==rangeToken)return;
    currentDays=days;
    result=analyze(days,Number($('threshold').value),Number($('minimum-days').value),$('include-sparse').checked);
    $('stat-days').textContent=formatNumber(days.length);
    $('stat-readings').textContent=formatNumber(result.observations);
    $('stat-windows').textContent=formatNumber(result.accepted);
    $('notice').textContent=dates.length?`${from} — ${to} · ${dates.length} recorded days${result.best.every(v=>!v)?' · Not enough complete hours for this minimum sample size. Try a wider range or fewer sample days.':''}`:'No recorded days in this range. Try another date range. 這段期間沒有資料。';
    $('comfort-rule').textContent=`Comfortable = at least 90% of observations in a 60-minute window are ≤${$('threshold').value} people. Only quality-checked windows contribute.`;
    renderHeatmap(); renderAverage(); renderDailyChart();
    $('download-range').disabled=!days.length;
  } catch(error) {
    if(token!==rangeToken)return;
    $('notice').textContent=`Historical data couldn't be loaded. ${error.message}. Please reload or change the range to retry.`;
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
    button.type='button';button.disabled=!day;button.classList.toggle('recorded',!!day);button.setAttribute('aria-pressed',String(date===selectedDay));
    button.setAttribute('aria-label',`${dateLabel(date)} · ${day?`${day.samples} readings`:'No records'}`);
    if(day)button.title=`${day.samples} readings${day.mean!==null?` · ${day.mean.toFixed(1)} people average`:''}`;
    button.addEventListener('click',()=>selectDay(date));nodes.push(button);
  }
  $('calendar').replaceChildren(...nodes);
  $('previous-month').disabled=month<=manifest.days[0].date.slice(0,7);
  $('next-month').disabled=month>=manifest.days.at(-1).date.slice(0,7);
}
async function selectDay(date) {
  const token=++dayToken;selectedDay=date;renderCalendar();
  $('selected-date').textContent=dateLabel(date);$('day-detail').textContent='Loading this day…';$('day-stats').replaceChildren();
  emptyChart('daily-chart','Loading…');
  try {
    const day=await getDay(date);if(token!==dayToken)return;
    selectedRows=day.points.filter(([t])=>t>=OPEN&&t<CLOSE);renderDailyChart();
  } catch(error) {if(token===dayToken){selectedRows=[];emptyChart('daily-chart','This day could not be loaded. Select it again to retry.');$('day-detail').textContent=error.message;}}
}
function renderDailyChart() {
  if(!selectedDay)return;
  lineChart('daily-chart',[{label:selectedDay,color:'#b75d8a',points:selectedRows}],`Gym occupancy on ${selectedDay}`,true);
  const values=selectedRows.map(p=>p[1]);
  const makeStat=(label,val)=>{const span=text('span','');span.append(text('strong',val),document.createTextNode(label));return span;};
  $('day-stats').replaceChildren(makeStat('avg',values.length?mean(values).toFixed(1):'—'),makeStat('peak',values.length?Math.max(...values):'—'),makeStat('readings',formatNumber(values.length)));
  $('day-detail').textContent=values.length?`${clock(selectedRows[0][0])}–${clock(selectedRows.at(-1)[0])} recorded · gaps >6.5 min stay blank. Records outside 09:00–20:50 are excluded.`:'No opening-hour readings on this date. 雖有紀錄，但不在分析時段內。';
}
function moveMonth(direction) {
  const date=new Date(`${$('calendar-month').value}-01T00:00:00Z`);date.setUTCMonth(date.getUTCMonth()+direction);
  $('calendar-month').value=date.toISOString().slice(0,7);renderCalendar();
}
function preset(value) {
  const last=manifest.days.at(-1).date, start=new Date(`${last}T00:00:00Z`);
  if(value!=='all')start.setUTCDate(start.getUTCDate()-Number(value)+1);
  $('date-from').value=value==='all'?manifest.days[0].date:[manifest.days[0].date,start.toISOString().slice(0,10)].sort().at(-1);
  $('date-to').value=last;
  document.querySelectorAll('[data-range]').forEach(button=>button.classList.toggle('active',button.dataset.range===String(value)));
  updateRange();
}
function download(name,contents,type) {
  const url=URL.createObjectURL(new Blob([contents],{type})), anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function refreshIndex(fresh) {
  if(!Array.isArray(fresh.days)||!fresh.days.length||fresh.version!==1||fresh.generated_at===manifest.generated_at)return;
  fresh.days=fresh.days.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.date)).sort((a,b)=>a.date.localeCompare(b.date));
  if(!fresh.days.length)return;
  const last=fresh.days.at(-1).date;
  manifest=fresh;cache.delete(last);
  $('archive-span').textContent=`${fresh.days[0].date} — ${last} · ${formatNumber(fresh.days.length)} recorded days · ${formatNumber(fresh.total_samples)} readings`;
  $('build-time').textContent=`Archive built ${new Date(fresh.generated_at).toLocaleString('en-GB',{timeZone:'Asia/Taipei',hour12:false})} · Taipei`;
  for(const id of ['date-from','date-to'])$(id).max=[last,taipeiNow()].sort().at(-1);
  $('calendar-month').max=last.slice(0,7);renderCalendar();
  if(selectedDay===last)selectDay(last);
  updateRange();
}
async function refreshLive() {
  if(liveBusy||!manifest)return;
  liveBusy=true;$('refresh-live').disabled=true;
  let latest=manifest.latest;
  try {
    const response=await fetch('data/manifest.json',{cache:'no-store'});
    if(response.ok){const fresh=await response.json();latest=fresh.latest;refreshIndex(fresh);}
    let liveCount=null, liveFetched=false;
    const url=latest.csv_url?new URL(latest.csv_url):null;
    const nowParts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).split(':').map(Number);
    const nowSeconds=nowParts[0]*3600+nowParts[1]*60;
    if(url?.protocol==='https:'&&url.hostname==='docs.google.com'&&url.pathname.startsWith('/spreadsheets/')&&url.pathname.includes('/pub')&&nowSeconds>=OPEN&&nowSeconds<CLOSE) {
      try {
        const response=await fetch(url,{signal:AbortSignal.timeout(12000),cache:'no-store'});
        if(response.ok){liveCount=parseCountCSV(await response.text());liveFetched=true;}
      } catch { /* The durable snapshot remains usable when browser CORS/network fails. */ }
    }
    const age=latest.captured_at?(Date.now()-Date.parse(latest.captured_at))/60000:Infinity;
    const recent=age>=-1&&age<=15;
    const count=liveFetched?liveCount:(recent&&latest.status==='valid'?latest.count:null);
    const valid=Number.isInteger(count)&&count>=0&&count<=500;
    $('live-count').textContent=valid?count:'—';
    $('live-badge').textContent=liveFetched?'Source fetched':valid?'Snapshot':latest.status==='closed'?'Outside hours':'Unavailable';
    $('live-message').textContent=valid?(count<=30?'Gym time!':count<=45?'fuwaa · a little busy':'Stay in lab'):latest.status==='source_tls_error'?'Official page has an expired TLS certificate. History still works.':liveFetched?'Official source reports no count.':'No current reading. Missing data is not zero.';
    const stamp=liveFetched?new Date().toISOString():latest.captured_at;
    $('live-time').textContent=stamp?`${liveFetched?'Fetched':'Last checked'} ${new Date(stamp).toLocaleString('en-GB',{timeZone:'Asia/Taipei',hour12:false})} · Taipei${!recent&&!liveFetched?' · stale':''}`:'No snapshot yet · Asia/Taipei';
    if(latest.source_warning)$('live-time').textContent+=' · previously published feed';
  } catch {
    $('live-count').textContent='—';$('live-badge').textContent='Offline';$('live-message').textContent='Live update failed. Historical charts remain available.';
  } finally {liveBusy=false;$('refresh-live').disabled=false;}
}
async function start() {
  try {
    const response=await fetch('data/manifest.json',{cache:'no-cache'});if(!response.ok)throw new Error('Archive index unavailable');
    manifest=await response.json();if(!Array.isArray(manifest.days)||!manifest.days.length)throw new Error('No recorded days yet');
    manifest.days=manifest.days.filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d.date)).sort((a,b)=>a.date.localeCompare(b.date));
    const first=manifest.days[0].date,last=manifest.days.at(-1).date;
    $('archive-span').textContent=`${first} — ${last} · ${formatNumber(manifest.days.length)} recorded days · ${formatNumber(manifest.total_samples)} readings`;
    $('build-time').textContent=`Archive built ${new Date(manifest.generated_at).toLocaleString('en-GB',{timeZone:'Asia/Taipei',hour12:false})} · Taipei`;
    for(const id of ['date-from','date-to']){$(id).min=first;$(id).max=[last,taipeiNow()].sort().at(-1);$(id).disabled=false;}
    $('calendar-month').min=first.slice(0,7);$('calendar-month').max=last.slice(0,7);$('calendar-month').value=last.slice(0,7);$('calendar-month').disabled=false;
    $('weekday-legend').replaceChildren(...WEEKDAYS.map((name,i)=>{const button=text('button','');button.type='button';button.setAttribute('aria-pressed','true');const swatch=text('span','','weekday-swatch');swatch.style.setProperty('--series',COLORS[i]);button.append(swatch,document.createTextNode(name));button.addEventListener('click',()=>{if(visible.has(i))visible.delete(i);else visible.add(i);button.setAttribute('aria-pressed',String(visible.has(i)));renderAverage();});return button;}));
    preset('90');selectDay(last);refreshLive();
    setInterval(()=>{if(!document.hidden)refreshLive();},60000);
  } catch(error) {$('notice').textContent=`Unable to load the archive: ${error.message}. Reload to retry.`;$('notice').classList.add('error');$('archive-span').textContent='Archive unavailable';$('live-message').textContent='No current reading.';}
}
$('filters').addEventListener('submit',event=>{event.preventDefault();updateRange();});
$('filters').addEventListener('change',()=>{document.querySelectorAll('[data-range]').forEach(b=>b.classList.remove('active'));updateRange();});
$('include-sparse').addEventListener('change',updateRange);
document.querySelectorAll('[data-range]').forEach(button=>button.addEventListener('click',()=>{if(manifest)preset(button.dataset.range);}));
$('previous-month').addEventListener('click',()=>moveMonth(-1));$('next-month').addEventListener('click',()=>moveMonth(1));$('calendar-month').addEventListener('change',renderCalendar);
$('refresh-live').addEventListener('click',refreshLive);
$('download-range').addEventListener('click',()=>{const rows=['timestamp,count'];for(const day of currentDays)for(const [second,count] of day.points)rows.push(`${day.date} ${clock(second)}:${String(second%60).padStart(2,'0')},${count}`);download(`i-gym_${$('date-from').value}_${$('date-to').value}.csv`,rows.join('\r\n'),'text/csv;charset=utf-8');});
document.querySelectorAll('.export').forEach(button=>button.addEventListener('click',()=>{const source=$(button.dataset.chart).querySelector('svg');if(!source)return;const svg=source.cloneNode(true),style=svgNode('style',{},'text{font-family:Arial,sans-serif;fill:#706676;font-size:14px}.axis-grid{stroke:#eee9f2}.axis-line{stroke:#d9d0e1}.hit-point{display:none}');svg.prepend(style);download(`i-gym_${button.dataset.chart}_${selectedDay??'archive'}.svg`,new XMLSerializer().serializeToString(svg),'image/svg+xml;charset=utf-8');}));
let resizeTimer;new ResizeObserver(()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{hideTip();renderHeatmap();renderAverage();renderDailyChart();},200);}).observe($('explore'));
start();
