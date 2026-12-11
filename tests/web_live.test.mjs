import test from 'node:test';
import assert from 'node:assert/strict';
import {LiveClient,trustedFeed,snapshotState,openingNow} from '../web/live.mjs';

const NOW=Date.parse('2026-12-11T12:00:00+08:00');
const FEED='https://docs.google.com/spreadsheets/d/e/verified/pub?output=csv';
const NEXT='https://docs.google.com/spreadsheets/d/e/new/pub?output=csv';
const snapshot=(count=20,age=60000)=>({csv_url:FEED,count,status:'valid',captured_at:new Date(NOW-age).toISOString()});
const response=value=>({ok:true,json:async()=>value,text:async()=>value});
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const memory=value=>({value:value?JSON.stringify(value):null,getItem(){return this.value;},setItem(_key,value){this.value=value;}});

test('cold start paints a recent snapshot before the Google request completes',async()=>{
  const csv=deferred(),updates=[],calls=[];
  const client=new LiveClient({now:()=>NOW,storage:null,fetcher:async url=>{
    calls.push(url);return url==='data/live.json'?response(snapshot()):csv.promise;
  }});
  const pending=client.refresh(value=>updates.push(value));
  await tick();
  assert.equal(updates[0].count,20);assert.equal(updates[0].liveFetched,false);
  assert.deepEqual(calls,['data/live.json',FEED]);
  csv.resolve(response('重訓室,24'));
  await pending;assert.equal(updates.at(-1).count,24);assert.equal(updates.at(-1).liveFetched,true);
});

test('returning visitors paint cache synchronously and fetch Google without waiting for metadata',async()=>{
  const metadata=deferred(),csv=deferred(),updates=[],calls=[];
  const client=new LiveClient({now:()=>NOW,storage:memory(snapshot()),fetcher:url=>{
    calls.push(url);return url===FEED?csv.promise:metadata.promise;
  }});
  const pending=client.refresh(value=>updates.push(value));
  assert.equal(updates[0].count,20);assert.deepEqual(calls,[FEED,'data/live.json']);
  csv.resolve(response('重訓室,25'));await tick();
  assert.equal(updates.at(-1).count,20); // Do not publish a result from an unconfirmed endpoint.
  metadata.resolve(response(snapshot(19)));await pending;
  assert.equal(updates.at(-1).count,25);assert.equal(updates.at(-1).liveFetched,true);
});

test('a metadata outage cannot block the cached official endpoint',async()=>{
  const updates=[];
  const client=new LiveClient({now:()=>NOW,storage:memory(snapshot()),fetcher:async url=>{
    if(url==='data/live.json')throw new Error('metadata down');return response('重訓室,0');
  }});
  await client.refresh(value=>updates.push(value));
  assert.equal(updates.at(-1).count,0);assert.equal(updates.at(-1).liveFetched,true);
});

test('unavailable is authoritative and never falls back to an old count afterward',async()=>{
  const metadata=deferred(),updates=[],storage=memory(snapshot());
  const client=new LiveClient({now:()=>NOW,storage,fetcher:async url=>url===FEED?response('重訓室,N/A'):metadata.promise});
  const pending=client.refresh(value=>updates.push(value));await tick();
  assert.equal(updates.at(-1).count,20);
  metadata.resolve(response(snapshot()));await pending;
  assert.equal(updates.at(-1).count,null);assert.equal(JSON.parse(storage.value).count,null);
});

test('stale, invalid, and far-future snapshots never masquerade as current counts',()=>{
  for(const value of [snapshot(30,16*60000),snapshot(30,-120000),snapshot('30'),snapshot(-1),snapshot(501)]){
    assert.equal(snapshotState(value,NOW).count,null);
  }
  assert.equal(snapshotState(snapshot(0),NOW).count,0);
  assert.equal(snapshotState(snapshot(30,15*60000),NOW).count,30);
});

test('an old closed snapshot cannot label the current opening period as outside hours',()=>{
  const view=snapshotState({...snapshot(null,18*60*60000),status:'closed'},NOW);
  assert.equal(view.count,null);assert.equal(view.status,'unavailable');
  assert.equal(snapshotState({status:'valid',count:30,captured_at:'invalid'},NOW).stamp,undefined);
});

test('an expired snapshot is hidden when every live request fails',async()=>{
  const updates=[],old=snapshot(40,16*60000);
  const client=new LiveClient({now:()=>NOW,storage:memory(old),fetcher:async url=>{
    if(url===FEED)throw new Error('offline');return response(old);
  }});
  await client.refresh(value=>updates.push(value));
  assert.equal(updates.length,1);assert.equal(updates[0].count,null);assert.equal(updates[0].recent,false);
});

test('only HTTPS published Google endpoints are requested',async()=>{
  for(const url of ['http://docs.google.com/spreadsheets/d/e/a/pub','https://docs.google.com.attacker.test/spreadsheets/d/e/a/pub','https://docs.google.com:444/spreadsheets/d/e/a/pub','https://user@docs.google.com/spreadsheets/d/e/a/pub',null])assert.equal(trustedFeed(url),null);
  const calls=[];
  const client=new LiveClient({now:()=>NOW,storage:null,fetcher:async url=>{calls.push(url);return response({...snapshot(),csv_url:'https://attacker.test/pub'});}});
  await client.refresh(()=>{});assert.deepEqual(calls,['data/live.json']);
});

test('outside Taipei opening hours resolves immediately without network requests',async()=>{
  let calls=0;const updates=[],now=Date.parse('2026-12-11T21:00:00+08:00');
  const client=new LiveClient({now:()=>now,storage:memory(snapshot()),fetcher:()=>{calls++;}});
  await client.refresh(value=>updates.push(value));
  assert.equal(calls,0);assert.equal(updates[0].status,'closed');assert.equal(updates[0].count,null);
  assert.equal(openingNow(Date.parse('2026-12-11T09:00:00+08:00')),true);
  assert.equal(openingNow(Date.parse('2026-12-11T20:50:00+08:00')),false);
});

test('blocked storage and malformed cache do not prevent live reads',async()=>{
  for(const storage of [{getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}},memory(null)]){
    if('value' in storage)storage.value='bad json';
    const updates=[];
    await new LiveClient({now:()=>NOW,storage,fetcher:async url=>response(url==='data/live.json'?snapshot():'重訓室,31')}).refresh(value=>updates.push(value));
    assert.equal(updates.at(-1).count,31);
  }
});

test('when the endpoint changes, a late old response cannot replace the new reading',async()=>{
  const old=deferred(),updates=[];
  const client=new LiveClient({now:()=>NOW,storage:memory(snapshot()),fetcher:async url=>{
    if(url===FEED)return old.promise;
    return response(url==='data/live.json'?{...snapshot(),csv_url:NEXT}:'重訓室,35');
  }});
  const pending=client.refresh(value=>updates.push(value));await tick();
  assert.equal(updates.at(-1).count,35);
  old.resolve(response('重訓室,19'));await pending;assert.equal(updates.at(-1).count,35);
});

test('a newer unavailable snapshot invalidates cached counts even if Google is offline',async()=>{
  const storage=memory(snapshot()),updates=[];
  const client=new LiveClient({now:()=>NOW,storage,fetcher:async url=>{
    if(url===FEED)throw new Error('offline');
    return response({...snapshot(null,0),status:'unavailable'});
  }});
  await client.refresh(value=>updates.push(value));
  assert.equal(updates.at(-1).count,null);assert.equal(JSON.parse(storage.value).status,'unavailable');
});

test('repeated refreshes never paint an intermediate snapshot over the current direct reading',async()=>{
  let now=NOW,csv=response('重訓室,34'),meta=snapshot(29);
  const updates=[];
  const client=new LiveClient({now:()=>now,storage:null,fetcher:async url=>url===FEED?csv:response(meta)});
  await client.refresh(value=>updates.push(value));
  updates.length=0;
  now+=10000;meta=snapshot(28,0);
  const deferredCSV=deferred();csv=deferredCSV.promise;
  const pending=client.refresh(value=>updates.push(value));
  await tick();assert.deepEqual(updates,[]);
  deferredCSV.resolve(response('重訓室,35'));await pending;
  assert.deepEqual(updates.map(v=>[v.count,v.liveFetched]),[[35,true]]);
});

test('a transient refresh failure leaves the recent direct count and its timestamp alone',async()=>{
  let now=NOW,fail=false;const updates=[];
  const client=new LiveClient({now:()=>now,storage:null,fetcher:async url=>{
    if(url===FEED&&fail)throw new Error('network');
    return url===FEED?response('重訓室,34'):response(snapshot(21));
  }});
  await client.refresh(value=>updates.push(value));
  fail=true;now+=2*60000;
  await client.refresh(value=>updates.push(value));
  assert.deepEqual(updates.map(v=>v.count),[21,34]);
  now+=14*60000;
  await client.refresh(value=>updates.push(value));
  assert.equal(updates.at(-1).count,null);
});
