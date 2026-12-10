import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleDeviation,hasDailyData,OPEN,CLOSE,STARTS,weekday,clock,cleanPoints,windowStats,analyze,segments,parseCountCSV,stagnantIntervals,filterInactive,workoutStarts,dateRangeForPreset} from '../web/analysis.mjs';

const dense = (count=30) => Array.from({length:60},(_,i)=>[OPEN+i*60,count]);
test('best-window expected occupancy and sigma use daily averages with n days',()=>{
  const days=['2026-11-02','2026-11-09','2026-11-16'].map((date,i)=>({date,points:dense(20+i*10)}));
  const best=analyze(days,40,1).best[0];
  assert.equal(best.average,30);assert.equal(best.deviation,10);assert.equal(best.days,3);
  assert.equal(analyze(days.slice(0,1),40,1).best[0].deviation,null);
  assert.equal(sampleDeviation([]),null);
});
test('single-reading dates are unavailable even when another reading is outside opening hours',()=>{
  assert.equal(hasDailyData({date:'2026-12-06',samples:1,opening_samples:1}),false);
  assert.equal(hasDailyData({date:'2026-12-06',samples:2,opening_samples:1}),false);
  assert.equal(hasDailyData({date:'2026-12-06',samples:2,opening_samples:2}),true);
  assert.equal(hasDailyData({date:'2026-12-06',samples:20}),false);
  assert.equal(hasDailyData({date:'invalid',opening_samples:20}),false);
});
test('Taipei calendar and last full opening-hour window',()=>{
  assert.equal(weekday('2026-12-01'),1);assert.equal(clock(CLOSE),'20:50');
  assert.equal(STARTS.at(-1)+3600,CLOSE);
});
test('clean rows, preserve zero, discard malformed and deduplicate timestamps',()=>{
  assert.deepEqual(cleanPoints([[32400,0],[32460,-1],[32400,8],[32460,1.5],[86400,10],[1,501],[32401,30]]),[[32400,8],[32401,30]]);
});
test('90% threshold is inclusive and adjustable',()=>{
  const points=dense();for(let i=0;i<6;i++)points[i][1]=31;
  assert.equal(windowStats(points,OPEN,30).comfortable,true);
  points[6][1]=31;assert.equal(windowStats(points,OPEN,30).comfortable,false);
  assert.equal(windowStats(points,OPEN,31).comfortable,true);
});
test('incomplete and gappy dense hours cannot be comfortable',()=>{
  assert.equal(windowStats(dense().slice(0,50),OPEN,30),null);
  assert.equal(windowStats(dense().filter((_,i)=>i<20||i>26),OPEN,30),null);
});
test('five-minute snapshots require explicit inclusion and sufficient coverage',()=>{
  const sparse=Array.from({length:12},(_,i)=>[OPEN+i*300,20]);
  assert.equal(windowStats(sparse,OPEN,30).comfortable,true);
  assert.equal(windowStats(sparse,OPEN,30,false),null);
  assert.equal(windowStats(sparse.filter((_,i)=>i!==4),OPEN,30),null);
  assert.equal(windowStats(sparse.slice(0,9),OPEN,30),null);
});
test('weekday curves give each day equal weight; missing values are never zero',()=>{
  const a={date:'2026-11-02',points:Array.from({length:10},(_,i)=>[OPEN+i*60,10])};
  const b={date:'2026-11-09',points:[[OPEN,50]]};
  const r=analyze([a,b],30,1);
  assert.equal(r.curves[0][0].value,30);assert.equal(r.curves[0][0].days,2);
  assert.equal(r.curves[1].length,0);assert.equal(r.best[0],null);
});
test('minimum sample days and best-hour ranking',()=>{
  const days=['2026-11-02','2026-11-09','2026-11-16'].map(date=>({date,points:dense(20)}));
  assert.equal(analyze(days,30,3).best[0].probability,1);
  assert.equal(analyze(days,30,4).best[0],null);
  assert.equal(analyze([],30,1).observations,0);
});

test('a seven-day selection can display one quality-checked day per weekday',()=>{
  const days=Array.from({length:7},(_,i)=>({date:`2026-12-${String(i+1).padStart(2,'0')}`,points:dense(20)}));
  const result=analyze(days,30,1);
  assert.equal(result.best.filter(Boolean).length,7);
  for(const best of result.best){assert.equal(best.days,1);assert.equal(best.probability,1);}
  // Removing the day-count requirement never turns an incomplete hour into evidence.
  const partial=analyze([{date:'2026-12-01',points:dense(20).slice(0,10)}],30,1);
  assert.equal(partial.best[1],null);
});
test('graph areas start and end only on real observations',()=>{
  assert.deepEqual(segments([[36000,20],[36060,21],[40000,30]]),[[[36000,20],[36060,21]],[[40000,30]]]);
});
test('official CSV handles unavailable, quoted labels and limits',()=>{
  assert.equal(parseCountCSV('\uFEFF場地,人數\n"重訓室","32人"\n'),32);
  assert.equal(parseCountCSV('重訓室,N/A'),null);
  assert.equal(parseCountCSV('重訓室,0'),0);
  assert.equal(parseCountCSV('重訓室,501'),null);
  assert.equal(parseCountCSV('重訓室,-1'),null);
});
test('suspected inactive periods need a full hour and a strict <3 count range',()=>{
  assert.deepEqual(stagnantIntervals(Array.from({length:61},(_,i)=>[OPEN+i*60,2+i%3])),[[OPEN,OPEN+3600]]);
  assert.deepEqual(stagnantIntervals(Array.from({length:60},(_,i)=>[OPEN+i*60,3])),[]);
  assert.deepEqual(stagnantIntervals(Array.from({length:121},(_,i)=>[OPEN+i*60,2+(i%2)*3])),[]);
});
test('long missing gaps do not imply closure, including sparse records',()=>{
  assert.deepEqual(stagnantIntervals(Array.from({length:121},(_,i)=>[OPEN+i*60,3]).filter((_,i)=>i<50||i>70)),[]);
  assert.equal(stagnantIntervals(Array.from({length:13},(_,i)=>[OPEN+i*300,3])).length,1);
});
test('flagged raw records remain intact and opt-out restores statistics',()=>{
  const points=Array.from({length:121},(_,i)=>[OPEN+i*60,3]);
  const days=[{date:'2026-11-02',points}];
  assert.equal(analyze(days,30,1).observations,0);
  assert.equal(analyze(days,30,1).excluded,121);
  assert.equal(analyze(days,30,1,true,false).observations,121);
  assert.equal(points.length,121);
  assert.equal(filterInactive(points,false).points.length,121);
});
test('two-hour start times never extend beyond closing',()=>{
  assert.equal(workoutStarts(60).length,66);
  assert.equal(workoutStarts(120).length,60);
  assert.equal(workoutStarts(120).at(-1)+7200,CLOSE);
  assert.throws(()=>workoutStarts(90),RangeError);
});
test('two-hour comfort evaluates both hours, not only the first',()=>{
  const points=Array.from({length:120},(_,i)=>[OPEN+i*60,i<60?20:50]);
  assert.equal(windowStats(points,OPEN,40,true,60).comfortable,true);
  assert.equal(windowStats(points,OPEN,40,true,120).comfortable,false);
  assert.equal(windowStats(points.slice(0,60),OPEN,40,true,120),null);
  assert.equal(windowStats(points,19*3600,40,true,120),null);
});
test('two-hour 90 percent boundary and sparse quality scale with duration',()=>{
  const points=Array.from({length:120},(_,i)=>[OPEN+i*60,i<108?40:41]);
  assert.equal(windowStats(points,OPEN,40,true,120).comfortable,true);
  points[107][1]=41;assert.equal(windowStats(points,OPEN,40,true,120).comfortable,false);
  const sparse=Array.from({length:24},(_,i)=>[OPEN+i*300,20]);
  assert.equal(windowStats(sparse,OPEN,40,true,120).comfortable,true);
  assert.equal(windowStats(sparse,OPEN,40,false,120),null);
  assert.equal(windowStats(sparse.filter((_,i)=>i!==17),OPEN,40,true,120),null);
});
test('two-hour analysis uses matching grid, daily evidence, and duration metadata',()=>{
  const days=['2026-11-02','2026-11-09','2026-11-16'].map(date=>({date,points:Array.from({length:120},(_,i)=>[OPEN+i*60,20+4*(i%2)])}));
  const result=analyze(days,40,3,true,true,120);
  assert.equal(result.durationMinutes,120);assert.equal(result.heatmap[0].length,60);
  assert.equal(result.best[0].days,3);assert.equal(result.best[0].probability,1);
  assert.equal(analyze(days.slice(0,2),40,3,true,true,120).best[0],null);
});
test('lookback shortcuts are inclusive and anchored to today, not last record',()=>{
  const args=['2026-03-21','2026-12-05','2026-12-08'];
  assert.deepEqual(dateRangeForPreset(...args,'7'),{from:'2026-12-02',to:'2026-12-08'});
  assert.deepEqual(dateRangeForPreset(...args,'30'),{from:'2026-11-09',to:'2026-12-08'});
  assert.deepEqual(dateRangeForPreset(...args,'all'),{from:'2026-03-21',to:'2026-12-05'});
  assert.throws(()=>dateRangeForPreset(...args,'90'),RangeError);
});
