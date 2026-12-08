export const messages = {
  en: {
    pageTitle:'I-GYM · Real Time Monitor', skip:'Skip to charts', home:'I-GYM home', nav:'Main navigation', dailyNav:'Daily archive', languageLabel:'Language',
    archiveLoading:'Loading your crowd archive…', liveTitle:'Gym right now', checking:'Checking', people:'people', connecting:'Connecting to the official source.', taipeiTimes:'All times · Asia/Taipei', refreshCount:'Refresh count',
    exploreTitle:'Statistical period settings', downloadCSV:'Download CSV', statisticalPeriod:'Statistical period', from:'From', to:'To', comfortLimit:'Comfort limit', workoutTime:'Workout time', oneHour:'1 hr', twoHours:'2 hr', lookbackTitle:'Look back from today', shortcuts:'Date range shortcuts', days7:'7 days', days30:'30 days', allData:'All data',
    includeSparse:'Include quality-checked 5-min snapshots', excludeInactive:'Exclude suspected inactive periods', loadingHistory:'Loading historical data…', recordedDays:'recorded days', openingReadings:'eligible readings', checkedHours:'quality-checked windows',
    heatTitle:'Find your quiet hour', heatSubtitle:'Which {hours}-hour window is more likely to give you a little space?', saveSVG:'Save SVG', notEnough:'Not enough data', heatScale:'0–100% comfortable', bestHour:'Best observed window', heatLabel:'Comfortable {hours}-hour workout probability by weekday and start time', heatHint:'Hover, focus, or tap a cell for its sample size. Historical frequencies, not predictions.', bestHoursLabel:'Best observed window per weekday',
    methodTitle:'How is a comfortable workout calculated?', comfortRule:'Comfortable = at least 90% of readings in a {minutes}-minute window are ≤{limit} people. Only quality-checked windows contribute.',
    samplingMethod:'For a {minutes}-minute workout: 1-min data needs ≥{denseSamples} readings, boundaries within 2.5 min, no gap >5 min. Optional 5-min data needs ≥{sparseSamples} readings, boundaries within 6 min, no gap >6.5 min. Sparse records have greater uncertainty; turn snapshots off for a stricter comparison.',
    grayMethod:'Every weekday/start-time cell needs at least 3 sample days. Gray means insufficient evidence, not an empty gym. Analysis hours are 09:00–20:50; temporary closures are not officially verified.',
    inactiveMethod:'Suspected inactivity: observed for at least 60 continuous minutes with max−min <3 people and no gap >6.5 min. Flagged intervals are excluded by default, but raw CSV is retained. A genuinely quiet hour may also be flagged—toggle the filter to compare.',
    averageTitle:'Average people by weekday', averageSubtitle:'10-minute bins. Each recorded day has equal weight.', toggleWeekdays:'Toggle weekdays', averageNote:'Tap a weekday to show or hide its line. Missing periods stay blank; suspected inactive periods are excluded when the filter is on.',
    dailyTitle:'Your crowd calendar', dailySubtitle:'Pick a day. See the rhythm of the gym.', previousMonth:'Previous month', nextMonth:'Next month', calendarMonth:'Calendar month', chooseDate:'Choose a recorded date', calendarKey:'Recorded day · gray dates have no records', calendarIndependent:'Calendar selection is independent of the statistics date range.', chooseDay:'Choose a day',
    footerSlogan:'Less waiting. More lifting.', independent:'Independent student project · Real-time occupancy data from', sourceName:'NCU PE Office', scheduleNote:'Archive updates target every 5 min during 09:00–20:50. GitHub scheduling may be delayed or skipped. No invented or predicted readings.', noscript:'Enable JavaScript to explore the charts. CSV records are also available on GitHub.',
    archiveSummary:'Recorded {range} · {days} days of data', built:'Archive built {time} · Taipei', noReadings:'No eligible readings for this selection.', comfortLine:'Comfort ≤{limit}', sampleDays:'{days} sample days', sparseDays:' ({days} sparse)', sampleReadings:'{count} readings', averagePeople:'{count} people average',
    comfortable:'{percent}% comfortable', workoutStart:'Workout start time · {minutes}-minute windows', loadingDays:'Loading {days} recorded days…', invalidRange:'Choose valid dates (From ≤ To), and a whole-number crowd limit from 0 to 500.', rangeSummary:'{from} — {to} · {days} recorded days', noHours:'Not enough complete workouts. Try a wider range: each weekday/start time needs 3 sample days.', noRange:'No recorded days in this range. Try another date range.', excludedSummary:'{count} suspected inactive readings excluded.', historyError:'Historical data could not be loaded. Reload or change the range to retry.', dayLoading:'Loading this day…', loading:'Loading…', dayError:'This day could not be loaded. Select it again to retry.',
    singleReading:'One reading', singleNoTrend:'Only one reading was recorded. A daily trend is not available.', peopleValue:'{count} people', snapshotValue:'{time} · {count} people', dailyTapHint:'Tap the chart near a reading for its exact time and count.', noReadingHere:'No recorded reading at this time.',
    avg:'avg', peak:'peak', readings:'readings', dayCoverage:'{from}–{to} recorded · gaps >6.5 min stay blank.', noOpening:'No opening-hour readings on this date.', rawRetained:'Raw records retained.', suspectedInactive:'Suspected inactive', dailyChartTitle:'Gym occupancy on {date}', noRecords:'No records',
    sourceFetched:'Source fetched', snapshot:'Snapshot', outsideHours:'Outside hours', unavailable:'Unavailable', gymTime:'Gym time!', stayLab:'Stay in lab', tlsError:'Official page has a TLS certificate error. History still works.', noCount:'Official source reports no count.', noCurrent:'No current reading. Missing data is not zero.', fetched:'Fetched', lastChecked:'Last checked', stale:'stale', noSnapshot:'No snapshot yet · Asia/Taipei', offline:'Offline', liveError:'Live update failed. Historical charts remain available.', sourceFallback:'Using the previously published Google feed while the official wrapper is unavailable.', archiveError:'Unable to load the archive. Reload to retry.', archiveUnavailable:'Archive unavailable',
    mobileWeekday:'Heatmap weekday', startTime:'Start time', mobileHeatHint:'Choose a weekday, then tap a start time for details. Each cell is a full {minutes}-minute workout window.', weekdayLine:'{weekday} average occupancy',
    forecastTitle:'Gym crowd forecasting', inDevelopment:'In development', forecastTeaser:'A little foresight for your next workout. Stay tuned—forecasts are not available yet.',
  },
  zh: {
    pageTitle:'I-GYM · 中央健身房即時人數', skip:'跳至統計圖表', home:'I-GYM 首頁', nav:'主要導覽', dailyNav:'單日紀錄', languageLabel:'語言',
    archiveLoading:'正在載入人數紀錄…', liveTitle:'健身房現在幾人', checking:'查詢中', people:'人', connecting:'正在連接官方人數來源。', taipeiTimes:'所有時間 · 台北時間', refreshCount:'重新整理人數',
    exploreTitle:'統計期間設定', downloadCSV:'下載 CSV', statisticalPeriod:'統計期間', from:'從', to:'至', comfortLimit:'舒適人數門檻', workoutTime:'健身時長', oneHour:'1 小時', twoHours:'2 小時', lookbackTitle:'從今天往回看', shortcuts:'日期區間快捷鍵', days7:'近 7 天', days30:'近 30 天', allData:'全部資料',
    includeSparse:'納入通過檢查的 5 分鐘紀錄', excludeInactive:'排除疑似未開放／停滯區間', loadingHistory:'正在載入歷史資料…', recordedDays:'有紀錄天數', openingReadings:'可用觀測筆數', checkedHours:'通過檢查的健身視窗',
    heatTitle:'找個舒服的健身時段', heatSubtitle:'哪個 {hours} 小時的時段，更有機會舒服健？', saveSVG:'儲存 SVG', notEnough:'資料不足', heatScale:'舒適比例 0–100%', bestHour:'最佳歷史時段', heatLabel:'各星期與開始時間的 {hours} 小時健身舒適比例', heatHint:'滑鼠移入、鍵盤聚焦或點選格子，查看樣本天數。這是歷史比例，不是預測。', bestHoursLabel:'各星期最佳歷史開始時間',
    methodTitle:'如何計算舒服的健身時段？', comfortRule:'舒適＝{minutes} 分鐘內至少 90% 的紀錄 ≤{limit} 人，且資料完整度通過檢查。',
    samplingMethod:'{minutes} 分鐘的健身視窗：每分鐘紀錄至少 {denseSamples} 筆，首尾距視窗邊界不超過 2.5 分鐘、間隔不超過 5 分鐘；納入 5 分鐘紀錄時，至少 {sparseSamples} 筆、首尾距邊界不超過 6 分鐘、間隔不超過 6.5 分鐘。稀疏資料的不確定性較高，可關閉以比較較嚴格的結果。',
    grayMethod:'每個星期／開始時間至少需要 3 個樣本日。灰格代表資料不足，不是 0 人或 0%。分析時段為 09:00–20:50；未取得官方臨時休館確認。',
    inactiveMethod:'疑似停滯：持續觀測至少 60 分鐘，最高與最低人數差小於 3 人，且中間無超過 6.5 分鐘的缺口。預設排除此區間，但原始 CSV 一律保留。真正安靜的時段也可能被標記，可切換篩選比較。',
    averageTitle:'各星期平均人數', averageSubtitle:'每 10 分鐘分組，每個有紀錄的日期等權計算。', toggleWeekdays:'顯示或隱藏星期走勢', averageNote:'點選星期可顯示／隱藏走勢。缺資料保持空白；開啟停滯篩選時，疑似區間不納入統計。',
    dailyTitle:'人數月曆', dailySubtitle:'挑一天，看看那天健身房的節奏。', previousMonth:'上一個月', nextMonth:'下一個月', calendarMonth:'月曆月份', chooseDate:'選擇有紀錄的日期', calendarKey:'有紀錄日期 · 灰色日期沒有紀錄', calendarIndependent:'月曆點選獨立於上方統計日期區間。', chooseDay:'選擇一天',
    footerSlogan:'少等器材，多練幾組。要猛 !!', independent:'獨立學生專案 · 即時人數資料來自', sourceName:'中央大學體育室', scheduleNote:'09:00–20:50 以每 5 分鐘收集為目標。GitHub 排程可能延遲或跳過；不補造、不預測人數。', noscript:'請啟用 JavaScript 查看互動圖表，也可到 GitHub 取得 CSV 紀錄。',
    archiveSummary:'紀錄期間 {range} · 共 {days} 天有資料', built:'資料建置於 {time} · 台北時間', noReadings:'目前選擇沒有可用的人數紀錄。', comfortLine:'舒適 ≤{limit} 人', sampleDays:'{days} 個樣本日', sparseDays:'（其中 {days} 天為稀疏紀錄）', sampleReadings:'{count} 筆紀錄', averagePeople:'平均 {count} 人',
    comfortable:'{percent}% 舒適', workoutStart:'健身開始時間 · 每格為連續 {minutes} 分鐘', loadingDays:'正在載入 {days} 天的紀錄…', invalidRange:'請確認開始日期不晚於結束日期，且人數門檻為 0–500 的整數。', rangeSummary:'{from} — {to} · {days} 天有紀錄', noHours:'完整健身視窗不足，請擴大區間；每個星期／開始時間至少需要 3 個樣本日。', noRange:'這段期間沒有紀錄，請調整日期區間。', excludedSummary:'已排除 {count} 筆疑似停滯紀錄。', historyError:'歷史資料載入失敗，請重新整理或調整日期區間重試。', dayLoading:'正在載入這一天…', loading:'載入中…', dayError:'無法載入這一天，請再次點選重試。',
    singleReading:'當天只有一筆紀錄', singleNoTrend:'只有單筆快照，無法判斷全天走勢。', peopleValue:'{count} 人', snapshotValue:'{time} · {count} 人', dailyTapHint:'點選圖上有資料的時段，即可查看時間和人數。', noReadingHere:'這個時段沒有紀錄。',
    avg:'平均', peak:'最高', readings:'筆紀錄', dayCoverage:'紀錄時間 {from}–{to} · 超過 6.5 分鐘的缺口保持空白。', noOpening:'這一天沒有分析時段內的紀錄。', rawRetained:'原始紀錄保留。', suspectedInactive:'疑似未開放／計數停滯', dailyChartTitle:'{date} 健身房人數', noRecords:'沒有紀錄',
    sourceFetched:'已讀取來源', snapshot:'定時快照', outsideHours:'非分析時段', unavailable:'無法取得', gymTime:'可以健！', stayLab:'先待實驗室', tlsError:'官方入口憑證異常，歷史資料仍可查詢。', noCount:'官方來源目前未提供人數。', noCurrent:'沒有目前人數；缺資料不代表 0 人。', fetched:'讀取於', lastChecked:'上次檢查', stale:'已過期', noSnapshot:'尚無快照 · 台北時間', offline:'離線', liveError:'即時更新失敗，歷史圖表仍可使用。', sourceFallback:'官方入口暫時無法使用，正使用先前公開的 Google 人數來源。', archiveError:'無法載入資料索引，請重新整理重試。', archiveUnavailable:'紀錄暫時無法取得',
    mobileWeekday:'熱圖星期', startTime:'開始時間', mobileHeatHint:'先選星期，再點選開始時間查看細節。每格都是連續 {minutes} 分鐘的健身視窗。', weekdayLine:'{weekday} 平均人數',
    forecastTitle:'健身房人數預測', inDevelopment:'開發中', forecastTeaser:'讓下一次出發更有把握。敬請期待，預測功能尚未開放。',
  },
};
export let language = 'en';
export const locale = () => language === 'zh' ? 'zh-TW' : 'en-US';
export const weekdayNames = () => language === 'zh' ? ['週一','週二','週三','週四','週五','週六','週日'] : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export function setLanguage(value) {language = value === 'zh' ? 'zh' : 'en'; return language;}
export function t(key, args = {}) {
  const message = messages[language][key] ?? messages.en[key];
  if (message === undefined) throw new Error(`Missing translation: ${key}`);
  return message.replace(/\{(\w+)\}/g, (_, name) => String(args[name] ?? ''));
}
export function archiveSummary(first, last, days) {
  const format = new Intl.DateTimeFormat(locale(), {timeZone:'UTC', year:'numeric', month:'short', day:'numeric'});
  return t('archiveSummary', {range:format.formatRange(new Date(`${first}T00:00:00Z`),new Date(`${last}T00:00:00Z`)),days:new Intl.NumberFormat(locale()).format(days)});
}
