import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastPeriods,englishWeather} from '../web/weather.mjs';

test('expired periods never display and the two next useful periods are ordered',()=>{
  const period=(start,end)=>({start:`2026-12-11T${start}:00+08:00`,end:`2026-12-11T${end}:00+08:00`});
  const old=period('12:00','15:00'),a=period('15:00','18:00'),b=period('18:00','21:00');
  assert.deepEqual(forecastPeriods({location:'中壢區',periods:[b,old,a]},Date.parse(a.start)),[a,b]);
  assert.deepEqual(forecastPeriods(null),[]);
  assert.equal(englishWeather(7,'陰'),'Cloudy');
});
