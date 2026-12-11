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
    const closed=()=>({count:null,status:'closed',recent:false,liveFetched:false});
    const emit=view=>{this.shown=view;onUpdate(view);};
    if(!openingNow(this.now())){emit(closed());return;}

    const hadView=Boolean(this.shown&&this.shown.status!=='closed');
    let previewed=false;
    const preview=snapshot=>{
      const view=snapshotState(snapshot,this.now());
      if(!hadView&&!previewed&&view.recent&&view.count!==null){
        previewed=true;emit(view);
      }
    };
    preview(this.cached);
    const readFeed=async url=>{
      if(!url)return null;
      try{
        const response=await this.fetcher(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});
        if(!response.ok)return null;
        const body=await response.text();
        // A proxy error page is not an authoritative "no count" CSV response.
        if(/^\s*</.test(body))return null;
        return {count:parseCountCSV(body),at:this.now()};
      }catch{return null;}
    };
    const known=this.feed, knownRequest=readFeed(known);
    let latest=null;
    try{
      const response=await this.fetcher('data/live.json',{cache:'no-cache',signal:AbortSignal.timeout(4000)});
      const value=response.ok?await response.json():null;
      if(value&&typeof value==='object'&&!Array.isArray(value))latest=value;
    }catch{/* The last known, published Google endpoint remains usable. */}
    preview(latest);
    const preferred=trustedFeed(latest?.csv_url)??known;
    this.feed=preferred;
    const direct=await (preferred===known?knownRequest:readFeed(preferred));
    if(!openingNow(this.now())){emit(closed());return;}
    if(direct){
      const snapshot={captured_at:new Date(direct.at).toISOString(),count:direct.count,status:direct.count===null?'unavailable':'valid'};
      this.save(snapshot);
      emit({count:direct.count,liveFetched:true,status:snapshot.status,stamp:snapshot.captured_at,recent:true,sourceWarning:latest?.source_warning});
      return;
    }

    const stamp=Date.parse(latest?.captured_at),cachedStamp=Date.parse(this.cached?.captured_at);
    const newer=Number.isFinite(stamp)&&stamp<=this.now()+60000&&(!Number.isFinite(cachedStamp)||stamp>cachedStamp);
    if(newer)this.save(latest);
    else if(this.cached)this.save(this.cached);
    const snapshot=newer?latest:this.cached??latest;
    const view=snapshotState(snapshot,this.now());
    // A failed refresh must not replace a recent on-screen direct reading with
    // an older snapshot or change its original read time and source label.
    if(this.shown?.liveFetched&&view.recent&&Date.parse(view.stamp)<=Date.parse(this.shown.stamp))return;
    if(previewed&&this.shown?.stamp===view.stamp&&this.shown?.count===view.count)return;
    emit({...view,offline:!latest&&!this.cached});
  }
}
