// All day strings and seconds-of-day refer to Asia/Taipei, never visitor time.
export const OPEN = 9 * 3600;
export const CLOSE = (20 * 60 + 50) * 60;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function workoutSeconds(durationMinutes) {
  if (![60, 120].includes(durationMinutes)) throw new RangeError('Workout time must be 60 or 120 minutes');
  return durationMinutes * 60;
}
export function workoutStarts(durationMinutes = 60) {
  const duration = workoutSeconds(durationMinutes);
  return Array.from({length:Math.floor((CLOSE - OPEN - duration) / 600) + 1}, (_, i) => OPEN + i * 600);
}
export const STARTS = workoutStarts();
export const hasDailyData = day => /^\d{4}-\d{2}-\d{2}$/.test(day?.date ?? '') && Number.isInteger(day.opening_samples) && day.opening_samples >= 2;
export function dateRangeForPreset(first, last, today, value) {
  if (value === 'all') return {from:first, to:last};
  if (!['7', '30'].includes(String(value))) throw new RangeError('Unsupported date shortcut');
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - Number(value) + 1);
  return {from:[first, start.toISOString().slice(0,10)].sort().at(-1), to:today};
}
export const weekday = date => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
export const clock = second => `${String(Math.floor(second / 3600)).padStart(2, '0')}:${String(Math.floor(second / 60) % 60).padStart(2, '0')}`;
export const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
export function sampleDeviation(values) {
  if(values.length<2)return null;
  const average=mean(values);
  return Math.sqrt(values.reduce((sum,value)=>sum+(value-average)**2,0)/(values.length-1));
}
export function quantile(values, q) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), position = (sorted.length - 1) * q;
  const lo = Math.floor(position), hi = Math.ceil(position);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo);
}
export function cleanPoints(points) {
  const unique = new Map();
  for (const point of points ?? []) {
    if (Array.isArray(point) && point.length === 2 && Number.isInteger(point[0]) && point[0] >= 0 && point[0] < 86400 && Number.isInteger(point[1]) && point[1] >= 0 && point[1] <= 500) unique.set(point[0], point[1]);
  }
  return [...unique].sort((a, b) => a[0] - b[0]);
}
export function stagnantIntervals(points) {
  let left = 0, minimum = [], maximum = [];
  const intervals = [];
  points.forEach(([second, count], right) => {
    if (right && second - points[right - 1][0] > 390) {left = right; minimum = []; maximum = [];}
    while (minimum.length && points[minimum.at(-1)][1] >= count) minimum.pop();
    while (maximum.length && points[maximum.at(-1)][1] <= count) maximum.pop();
    minimum.push(right); maximum.push(right);
    while (points[maximum[0]][1] - points[minimum[0]][1] >= 3) {
      left++;
      while (minimum[0] < left) minimum.shift();
      while (maximum[0] < left) maximum.shift();
    }
    const start = points[left][0];
    if (second - start >= 3600) {
      if (intervals.length && start <= intervals.at(-1)[1]) intervals.at(-1)[1] = second;
      else intervals.push([start, second]);
    }
  });
  return intervals;
}
export function filterInactive(points, exclude = true) {
  const intervals = stagnantIntervals(points);
  if (!exclude) return {points, intervals, excluded: 0};
  let index = 0;
  const kept = points.filter(([second]) => {
    while (index < intervals.length && second > intervals[index][1]) index++;
    return index === intervals.length || second < intervals[index][0];
  });
  return {points: kept, intervals, excluded: points.length - kept.length};
}
export function windowStats(points, start, threshold, includeSparse = true, durationMinutes = 60) {
  const duration = workoutSeconds(durationMinutes), hours = durationMinutes / 60;
  if (start < OPEN || start + duration > CLOSE) return null;
  const rows = points.filter(([t]) => t >= start && t < start + duration);
  if (rows.length < 10 * hours) return null;
  const gaps = rows.slice(1).map((p, i) => p[0] - rows[i][0]);
  const sparse = quantile(gaps, 0.5) > 120;
  if (sparse && !includeSparse) return null;
  const margin = sparse ? 360 : 150, maxGap = sparse ? 390 : 300;
  if (rows.length < (sparse ? 10 : 45) * hours || rows[0][0] > start + margin || rows.at(-1)[0] < start + duration - margin || gaps.some(gap => gap > maxGap)) return null;
  const values = rows.map(p => p[1]), under = values.filter(n => n <= threshold).length;
  return {comfortable: under / rows.length >= 0.9, average: mean(values), p90: quantile(values, 0.9), samples: rows.length, sparse};
}
export function coverage(days, from, to, today, nowSeconds, excludeInactive = true) {
  const first = Date.parse(from), last = Date.parse(to), current = Date.parse(today), step=600;
  if (![first,last,current,nowSeconds].every(Number.isFinite) || first>last || first>current) return null;
  const end=Math.min(last,current), full=Math.floor((CLOSE-OPEN)/step);
  const available=Math.max(0,Math.min(full,Math.floor((nowSeconds-OPEN)/step)));
  const expected=(Math.floor((end-first)/86400000)+1)*full-(end===current?full-available:0);
  if (!expected) return null;
  let covered=0;
  for (const {date,points} of days) {
    if (date<from || date>to || date>today) continue;
    const limit=OPEN+step*(date===today?available:full);
    const eligible=cleanPoints(points).filter(([time])=>time>=OPEN&&time<CLOSE);
    const {points:filtered}=filterInactive(eligible,excludeInactive);
    covered+=new Set(filtered.filter(([time])=>time<limit).map(([time])=>Math.floor((time-OPEN)/step))).size;
  }
  return covered/expected;
}
export function analyze(days, threshold = 30, minimumDays = 3, includeSparse = true, excludeInactive = true, durationMinutes = 60) {
  const starts = workoutStarts(durationMinutes);
  const buckets = WEEKDAYS.map(() => starts.map(() => []));
  const curves = WEEKDAYS.map(() => new Map());
  let observations = 0, accepted = 0, excluded = 0, flaggedIntervals = 0;
  for (const day of days) {
    const filtered = filterInactive(cleanPoints(day.points).filter(([t]) => t >= OPEN && t < CLOSE), excludeInactive);
    const points = filtered.points;
    excluded += filtered.excluded; flaggedIntervals += filtered.intervals.length;
    const w = weekday(day.date);
    observations += points.length;
    const bins = new Map();
    for (const [t, n] of points) {
      const bin = Math.floor(t / 600) * 600;
      if (!bins.has(bin)) bins.set(bin, []);
      bins.get(bin).push(n);
    }
    for (const [bin, values] of bins) {
      if (!curves[w].has(bin)) curves[w].set(bin, []);
      curves[w].get(bin).push(mean(values)); // Each day has equal weight.
    }
    starts.forEach((start, i) => {
      const stats = windowStats(points, start, threshold, includeSparse, durationMinutes);
      if (stats) { buckets[w][i].push(stats); accepted++; }
    });
  }
  const heatmap = buckets.map((row, w) => row.map((values, i) => ({weekday: w, start: starts[i], days: values.length, probability: values.length >= minimumDays ? values.filter(v => v.comfortable).length / values.length : null, average: mean(values.map(v => v.average)), deviation:sampleDeviation(values.map(v=>v.average)), p90: mean(values.map(v => v.p90)), sparseDays: values.filter(v => v.sparse).length})));
  const best = heatmap.map(row => row.filter(cell => cell.probability !== null).sort((a, b) => b.probability - a.probability || a.p90 - b.p90 || a.average - b.average || a.start - b.start)[0] ?? null);
  return {heatmap, best, observations, accepted, excluded, flaggedIntervals, starts, durationMinutes, curves: curves.map(bins => [...bins].sort((a, b) => a[0] - b[0]).map(([time, values]) => ({time, value: mean(values), days: values.length, p16: values.length>=3?quantile(values,.16):null, p84: values.length>=3?quantile(values,.84):null})))};
}
export function segments(points, maxGap = 390) {
  const result = [];
  for (const point of points) {
    if (!result.length || point[0] - result.at(-1).at(-1)[0] > maxGap) result.push([]);
    result.at(-1).push(point);
  }
  return result;
}
export function parseCountCSV(text) {
  // Published counts are two-column CSV; support quoted fields and escaped quotes.
  const rows = []; let row = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (quoted && text[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
    else if (c === ',' && !quoted) { row.push(value.trim()); value = ''; }
    else if (c === '\n' && !quoted) { row.push(value.trim()); rows.push(row); row = []; value = ''; }
    else if (c !== '\r' || quoted) value += c;
  }
  row.push(value.trim()); rows.push(row);
  const cells = rows.find(r => r[0].replace(/^\uFEFF/, '') === '重訓室');
  if (!cells || !/^(\d+)\s*人?$/.test(cells[1])) return null;
  const n = Number(cells[1].replace(/\s*人$/, ''));
  return n <= 500 ? n : null;
}
