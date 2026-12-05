import test from 'node:test';
import assert from 'node:assert/strict';
import {OPEN,CLOSE,STARTS,weekday,clock,cleanPoints,windowStats,analyze,segments,parseCountCSV,stagnantIntervals,filterInactive} from '../web/analysis.mjs';

const dense = (count=30) => Array.from({length:60},(_,i)=>[OPEN+i*60,count]);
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
