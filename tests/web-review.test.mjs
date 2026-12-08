import test from 'node:test';
import assert from 'node:assert/strict';
import {OPEN,CLOSE,coverage,analyze} from '../web/analysis.mjs';

test('coverage counts unique 10-minute bins and includes days without observations',()=>{
  const day={date:'2026-12-07',points:[[OPEN,20],[OPEN+180,21],[OPEN+700,22],[CLOSE,55]]};
  assert.equal(coverage([day],'2026-12-07','2026-12-08','2026-12-09',CLOSE),2/142);
  assert.equal(coverage([day],day.date,day.date,'2026-12-09',CLOSE),2/71);
});

test('current day coverage uses completed bins and excludes future dates',()=>{
  const day={date:'2026-12-07',points:[[OPEN,21],[OPEN+800,22]]};
  assert.equal(coverage([day],day.date,'2026-12-08',day.date,OPEN+800),1);
  assert.equal(coverage([day],day.date,'2026-12-08',day.date,OPEN+400),null);
});

test('weekday P16/P84 use one mean per recorded date, not the raw sample count',()=>{
  const days=[
    {date:'2026-12-07',points:[[OPEN,10],[OPEN+50,14]]},
    {date:'2026-12-14',points:[[OPEN,20]]},
    {date:'2026-12-21',points:[[OPEN,32]]},
  ];
  const curve=analyze(days).curves[0][0];
  assert.equal(curve.days,3);
  assert.equal(curve.p16,14.56);
  assert.equal(curve.p84,28.16);
  assert.equal(analyze(days.slice(0,2)).curves[0][0].p16,null);
});
