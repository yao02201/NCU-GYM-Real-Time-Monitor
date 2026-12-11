import {OPEN,CLOSE,parseCountCSV} from './analysis.mjs?v=20261211-fast-live';

const CACHE_KEY='i-gym-live-v1';
const MAX_AGE=15*60*1000;
const validCount=count=>Number.isInteger(count)&&count>=0&&count<=500;

export function trustedFeed(value) {
  try {
    const url=new URL(value);
    return url.protocol==='https:'&&url.host==='docs.google.com'&&!url.username&&!url.password&&url.pathname.startsWith('/spreadsheets/')&&url.pathname.endsWith('/pub')?url.href:null;
  } catch {return null;}
}

export function openingNow(now) {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(now)).split(':').map(Number);
  return parts[0]*3600+parts[1]*60>=OPEN&&parts[0]*3600+parts[1]*60<CLOSE;
}

export function snapshotState(snapshot,now) {
  const timestamp=Date.parse(snapshot?.captured_at),age=now-timestamp,open=openingNow(now);
  const recent=Number.isFinite(age)&&age>=-60000&&age<=MAX_AGE;
  return {
    count:open&&recent&&snapshot?.status==='valid'&&validCount(snapshot.count)?snapshot.count:null,
    stamp:Number.isFinite(timestamp)?snapshot.captured_at:undefined,recent,liveFetched:false,
    status:open?(snapshot?.status==='closed'?'unavailable':snapshot?.status):'closed',sourceWarning:snapshot?.source_warning,
  };
}

/** Live counts never wait for the historical archive or its charts. */
export class LiveClient {
  constructor({fetcher=(...args)=>globalThis.fetch(...args),storage,now=Date.now}={}) {
    this.fetcher=fetcher;this.now=now;
    try {this.storage=storage===undefined?globalThis.localStorage:storage;}catch{}
    try {this.cached=JSON.parse(this.storage?.getItem(CACHE_KEY)??'null');}catch{}
    this.feed=trustedFeed(this.cached?.csv_url);
  }

  save(snapshot) {
    if(!snapshot||!Number.isFinite(Date.parse(snapshot.captured_at)))return;
    this.cached={csv_url:this.feed,captured_at:snapshot.captured_at,status:snapshot.status,count:validCount(snapshot.count)?snapshot.count:null};
    try {this.storage?.setItem(CACHE_KEY,JSON.stringify(this.cached));}catch{}
  }

  async refresh(onUpdate) {
    if(!openingNow(this.now())) {
      onUpdate({count:null,status:'closed',recent:false,liveFetched:false});return;
    }
    let displayed=false,direct=false,newest=-Infinity,latest,preferred;
    const attempted=new Set();
    const showSnapshot=snapshot=>{
      const view=snapshotState(snapshot,this.now()),stamp=Date.parse(snapshot?.captured_at);
      if(!direct&&view.recent&&stamp>=newest&&(view.count!==null||snapshot?.status==='unavailable')) {
        newest=stamp;displayed=true;onUpdate(view);
      }
    };
    showSnapshot(this.cached);
    const readFeed=async candidate=>{
      const url=trustedFeed(candidate);
      if(!url||attempted.has(url))return;
      attempted.add(url);
      preferred=url;
      try {
        const response=await this.fetcher(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw new Error('Live feed unavailable');
        const count=parseCountCSV(await response.text()),now=this.now();
        if(url!==preferred)return;
        if(!openingNow(now)){direct=true;onUpdate({count:null,status:'closed',recent:false,liveFetched:false});return;}
        direct=true;
        const snapshot={captured_at:new Date(now).toISOString(),count,status:count===null?'unavailable':'valid'};
        this.feed=url;this.save(snapshot);
        onUpdate({count,liveFetched:true,status:snapshot.status,stamp:snapshot.captured_at,recent:true,sourceWarning:latest?.source_warning});
      } catch { /* A recent, clearly labeled snapshot remains usable. */ }
    };
    // Returning visitors start the known Google request immediately while
    // checking fresh lightweight metadata in parallel.
    const knownRequest=readFeed(this.feed);
    const metadataRequest=(async()=>{
      const response=await this.fetcher('data/live.json',{cache:'no-cache',signal:AbortSignal.timeout(4000)});
      if(!response.ok)throw new Error('Live metadata unavailable');
      latest=await response.json();
      if(!latest||typeof latest!=='object'||Array.isArray(latest))throw new Error('Invalid live metadata');
      showSnapshot(latest);
      await readFeed(latest.csv_url);
      // Remember a newly published endpoint even when its count is offline.
      const published=trustedFeed(latest.csv_url);
      if(published)this.feed=published;
      const stamp=Date.parse(latest.captured_at),cachedStamp=Date.parse(this.cached?.captured_at);
      if(!direct&&Number.isFinite(stamp)&&stamp<=this.now()+60000&&(!Number.isFinite(cachedStamp)||stamp>=cachedStamp))this.save(latest);
      else if(this.cached)this.save(this.cached);
    })();
    await Promise.allSettled([knownRequest,metadataRequest]);
    if(!direct&&!displayed) {
      const view=snapshotState(latest??this.cached,this.now());
      onUpdate({...view,offline:!latest&&!this.cached});
    }
  }
}
