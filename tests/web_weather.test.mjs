import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastPeriods,hourlyTemps,englishWeather} from '../web/weather.mjs';

test('expired periods never display and the two next useful periods are ordered',()=>{
  const period=(start,end)=>({start:`2026-12-11T${start}:00+08:00`,end:`2026-12-11T${end}:00+08:00`});
  const old=period('12:00','15:00'),a=period('15:00','18:00'),b=period('18:00','21:00');
  assert.deepEqual(forecastPeriods({location:'中壢區',periods:[b,old,a]},Date.parse(a.start)),[a,b]);
  assert.deepEqual(forecastPeriods(null),[]);
  assert.equal(englishWeather(7,'陰'),'Cloudy');
});

test('selects stamped hourly temperatures and only overlapping rain windows',()=>{
  const now=Date.parse('2026-12-11T17:55:00+08:00');
  const hours=['17','18','19','20','21'].map(at=>({at:`2026-12-11T${at}:00:00+08:00`,temp:18}));
  const windows=[['15','18'],['18','21'],['21','23']].map(([a,b])=>({start:`2026-12-11T${a}:00:00+08:00`,end:`2026-12-11T${b}:00:00+08:00`}));
  const data={location:'中壢區',hours,periods:windows};
  const view=hourlyTemps(data,now);
  assert.deepEqual(view,hours.slice(0,3));
  assert.deepEqual(forecastPeriods(data,now,view),windows.slice(0,2));
});

test('NCU campus forecast and explicitly identified Zhongli fallback are both accepted',()=>{
  const start='2026-12-11T18:00:00+08:00',end='2026-12-11T21:00:00+08:00';
  for(const location of ['中央大學','中壢區']){
    assert.deepEqual(forecastPeriods({location,periods:[{start,end}]},Date.parse(start)),[{start,end}]);
  }
});
