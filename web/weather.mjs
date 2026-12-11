// Keep only non-expired forecast periods near the current time, never observations.
const hour=3600000;
export function hourlyTemps(payload,now=Date.now()){
  if(payload?.location!=='中壢區'||!Array.isArray(payload.hours))return [];
  const floor=Math.floor(now/hour)*hour;
  return payload.hours.filter(point=>{
    const at=Date.parse(point?.at);
    return at>=floor&&at<floor+6*hour&&Number.isFinite(point.temp);
  }).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).slice(0,3);
}
export function forecastPeriods(payload,now=Date.now(),hours=[]){
  if(!['中央大學','中壢區'].includes(payload?.location)||!Array.isArray(payload.periods))return [];
  return payload.periods.filter(period=>{
    const start=Date.parse(period?.start),end=Date.parse(period?.end);
    if(!(end>now&&end>start))return false;
    if(!hours.length)return start<=now+9*hour;
    return hours.some(({at})=>{const t=Date.parse(at);return t>=start&&t<end;});
  }).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start)).slice(0,2);
}
export function englishWeather(code,zh){
  // Prefer the weather phenomenon itself for compound categories.
  if(/雪/.test(zh))return 'Snow';
  if(/雷/.test(zh))return 'Thunderstorms';
  if(/雨/.test(zh))return /短暫|陣雨/.test(zh)?'Showers':'Rain';
  if(/霧/.test(zh))return 'Fog';
  if(code===1)return 'Clear';
  if(code===2||code===3||/晴/.test(zh))return 'Partly cloudy';
  if(code>=4&&code<=7||/雲|陰/.test(zh))return 'Cloudy';
  return 'Forecast';
}
