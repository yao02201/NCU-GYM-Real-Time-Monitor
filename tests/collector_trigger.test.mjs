import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {dispatchCollection, isOpenTime} from '../cloud/collector-trigger/worker.mjs';
const now = Date.parse('2026-12-13T09:03:00+08:00');
const env = {GYM_GITHUB_TOKEN: 'unit-test-secret'};

test('opening window uses Taipei time at both boundaries', () => {
  for (const [time, expected] of [['08:59',false],['09:00',true],['20:49',true],['20:50',false]])
    assert.equal(isOpenTime(Date.parse(`2026-12-13T${time}:00+08:00`)), expected);
});
test('late cron never requests or backdates a reading', async () => {
  assert.deepEqual(await dispatchCollection(env, {now: Date.parse('2026-12-13T22:00:00+08:00'), fetch() {assert.fail('outside hours');}}), {status:'outside_hours'});
});
test('dispatch calls the existing main workflow', async () => {
  let calls = 0;
  const result = await dispatchCollection(env, {now, fetch: async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.github.com/repos/yao02201/NCU-GYM-Real-Time-Monitor/actions/workflows/gym-pages.yml/dispatches');
    assert.equal(init.method, 'POST'); assert.equal(init.redirect, 'error');
    assert.equal(init.headers.Authorization, 'Bearer unit-test-secret');
    assert.deepEqual(JSON.parse(init.body), {ref:'main'});
    return new Response(null, {status:204});
  }});
  assert.deepEqual(result, {status:'dispatched'}); assert.equal(calls,1);
});
test('temporary failures retry at most three times', async () => {
  let calls = 0; const delays = [];
  const result = await dispatchCollection(env, {now, sleep:async ms=>delays.push(ms), fetch:async()=>{
    calls++; if(calls===1)throw new Error('temporary disconnect');
    return new Response(null, {status:calls===2?503:204});
  }});
  assert.equal(result.status,'dispatched');assert.equal(calls,3);assert.deepEqual(delays,[1000,2000]);
});
test('rate-limit retry waiting is bounded', async () => {
  const delays=[];let calls=0;
  await dispatchCollection(env, {now,sleep:async ms=>delays.push(ms),fetch:async()=>{
    calls++;return new Response(null,{status:calls===1?429:204,headers:{'retry-after':'600'}});
  }});
  assert.deepEqual(delays,[5000]);
});
test('permission failures fail visibly without logging response secrets', async () => {
  let calls=0;
  await assert.rejects(dispatchCollection(env,{now,fetch:async()=>{
    calls++;return new Response('private detail unit-test-secret',{status:403});
  }}),error=>error.message.includes('HTTP 403')&&!error.message.includes(env.GYM_GITHUB_TOKEN));
  assert.equal(calls,1);
});
test('exhausted network retries do not leak exception contents', async () => {
  let calls=0;
  await assert.rejects(dispatchCollection(env,{now,sleep:async()=>{},fetch:async()=>{
    calls++;throw new Error(env.GYM_GITHUB_TOKEN);
  }}),error=>error.message.includes('3 attempts')&&!error.message.includes(env.GYM_GITHUB_TOKEN));
  assert.equal(calls,3);
});
test('invalid configuration cannot send credentials to another API host', async () => {
  await assert.rejects(dispatchCollection({}, {now}),/Missing GYM_GITHUB_TOKEN/);
  await assert.rejects(dispatchCollection({...env,GITHUB_REPOSITORY:'../../other/host'},{now}),/Invalid GITHUB_REPOSITORY/);
});
test('public HTTP requests cannot trigger collection', () => {
  assert.equal(worker.fetch(new Request('https://example.com/collect'),env).status,404);
});
