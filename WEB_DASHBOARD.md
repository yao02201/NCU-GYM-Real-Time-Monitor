# I-GYM web archive

[Open the interactive dashboard](https://yao02201.github.io/NCU-GYM-Real-Time-Monitor/)

- Choose a date range for the comfort heatmap and equal-day-weight weekday averages.
- Change the acceptable crowd limit (default **40 people**) and workout time (**1 or 2 hours**); charts update automatically. A heatmap cell can appear with **one quality-checked sample day**; its sample count remains visible.
- The default range is the last 30 days. Shortcuts offer **7 days / 30 days / All data**; lookback periods end on **today in Taipei**, not the last recorded date. All data covers the archive's actual first/last recorded dates.
- Click a recorded calendar date to plot that day's readings, including today's partial curve. New published records refresh the selected day automatically. Dates with fewer than two valid opening-hour readings are treated as missing: disabled in the calendar and excluded from web statistics. Raw records remain in the archive. The calendar is independent of the statistics range.
- Toggle weekday lines, inspect samples with tooltips, download range CSV, or save SVG charts with visible titles, date context, and the matching legends (including only the visible weekday lines).
- All dates and times are **Asia/Taipei**, including when viewed abroad.
- The layout automatically adapts to desktop and mobile. On phones, choose a weekday to explore touch-sized heatmap cells; desktop retains the full week/time matrix. English is the default, with a persistent EN / 中文 switch at the top right.

## Data and collection

The public archive contains only `timestamp,count` CSV records in `gym_count/`. The initial upload includes **156 recorded days / 102,789 observations**, from 2026-03-21 to 2026-12-04. A missing date is not an empty gym: only periods when readings were actually recorded are available.

`.github/workflows/gym-pages.yml` targets one official reading every **5 minutes during 09:00–20:50 Taipei time**. GitHub Actions schedules can run late or be skipped, and scheduled workflows can be disabled after repository inactivity. This is not a guaranteed real-time recorder. Check the repository's Actions tab if collection stops.

The collector securely discovers the public Google Sheets feed embedded in the [official NCU page](https://pe.ncu.edu.tw/about/66.html). A previously discovered HTTPS feed can be reused if the wrapper is unavailable. TLS verification is never disabled. Source/network errors and `N/A` are recorded as statuses, **not zero-count observations**.

During setup on 2026-12-05, the wrapper certificate was expired. Its previously embedded feed was recovered from a [public archive of the official page](https://web.archive.org/web/20260107222908/https://pe.ncu.edu.tw/about/66.html), then successfully checked over HTTPS against the live Google endpoint (including the weight-room label and browser CORS). `gym_feed.json` records this fallback and its provenance. Collection can use that feed now, but the current wrapper's embedding cannot be rechecked until the official certificate is repaired. Fallback use is recorded in snapshot metadata and shown on the live card; the collector still attempts fresh official-page discovery on every run.

The live card starts independently of the historical archive using the small `data/live.json` metadata file. It no longer downloads the archive index twice before requesting a count. Returning visitors can immediately see a local snapshot no older than 15 minutes, labeled as a snapshot with its original timestamp; the known HTTPS Google endpoint is requested in parallel with fresh metadata. Cold starts can show a recent published snapshot while the direct request completes. Historical loading failures do not block live counts. Browser CORS/network failures retain only a recent snapshot; stale counts are hidden. `N/A` clears the count and does not become zero. Fetch time does not prove when the upstream counter last changed.

The official feed provides a current count, not a historical API. Past gaps cannot be reconstructed. New server observations are committed by the workflow, then deployed in the **same run**; this avoids relying on bot commits to trigger another workflow. No computer needs to stay on for server collection. New desktop CSV files still need to be committed/pushed separately; pull the remote's new records before pushing.

## Statistics

- Fixed analysis hours: **09:00–20:50**. Temporary closures are not inferred.
- Weekday averages use 10-minute bins, averaging within each date first, then equally across dates with data in that bin. Missing bins are not zero-filled.
- Comfortable workout: **at least 90% of actual readings across the full selected duration** are at or below the limit. This is an observed frequency, not a forecast. A 2-hour window must end by 20:50, so its last possible start is 18:50 (versus 19:50 for 1 hour).
- Dense (roughly 1-minute) windows: at least 45 readings per workout hour (90 for 2 hours), boundary coverage within 2.5 minutes, gaps at most 5 minutes.
- Optional sparse (median gap >2 minutes) windows: at least 10 readings per workout hour (20 for 2 hours), boundary coverage within 6 minutes, gaps at most 6.5 minutes. Disable sparse snapshots for the original dense-data rule.
- The website accepts one sample day per weekday/start-time cell, so a 7-day range can display results. The full-window coverage checks still apply; a handful of isolated readings cannot describe a 1-/2-hour workout. Check sample days: a single day's 0%/100% is that day's outcome, not a reliable forecast. Gray means no eligible complete window. Stars rank by comfortable fraction, then lower P90, then lower average, then earlier start.
- Best-time cards show the historical mean of each eligible date's full-window average, the sample standard deviation of those daily averages (`σ`, using `n − 1`), and `n` sample days. With only one day, `σ` is unavailable. These describe historical observations, not model forecasts.
- Daily paths and shading begin/end on actual observations and break at gaps over 6.5 minutes. These criteria are different from the stricter dense heatmap quality rule.
- **Suspected inactive periods:** at least 60 elapsed minutes with `max(count) − min(count) < 3`, without any gap over 6.5 minutes. These periods are excluded from averages, heatmaps, recommendations, and daily summaries by default. The web filter can be disabled for comparison. Gray bands identify excluded periods on daily charts. This is a heuristic, **not proof that the gym was closed**; truly quiet periods may be flagged too. Raw CSV and CSV downloads are never deleted or rewritten by this filter.
- The same exclusion applies to Python analysis and the desktop history dashboard. Use `python gym_analysis.py --include-stagnant` to include flagged readings in command-line statistics.

## Local preview

```powershell
python -m pip install requests beautifulsoup4
python tools/build_web_data.py
python -m http.server 8766 --bind 127.0.0.1 --directory web
```

Open `http://127.0.0.1:8766/`. `web/data/` is generated and ignored by Git; the workflow recreates it from the CSV archive. No JavaScript build step or chart CDN is required.

```powershell
python -m unittest discover -s tests -p test_web_data.py -v
node --test tests/web_analysis.test.mjs
node --test tests/web_i18n.test.mjs
python tools/collect_snapshot.py
```

GitHub Pages is configured to use **GitHub Actions**. The workflow supports push, schedule, and manual dispatch. Its build job needs `contents: write` to preserve readings; its deployment job uses `pages: write` and `id-token: write`. No new persistent secret is required.

`tools/manage_pages.py` is an optional maintainer helper for Pages setup/status/manual dispatch. It uses existing Git credentials in memory only and never logs or saves them. It does not create credentials or expand access.

## 中文

網頁可選日期區間、舒適人數門檻與健身時長，自動重繪熱圖與星期平均走勢；下方月曆可獨立點選單日曲線，包括今天已保存的部分。新資料透過 GitHub Actions 在 GitHub 雲端擷取並保存，不需要本機或網頁開著；排程可能延遲或跳過，缺資料不會補成 0。官方來源無法安全連線時，歷史查詢仍然可用。

手機／電腦排版會依視窗寬度自動切換；預設英文，右上角可切換中文。疑似停滯區間預設排除，原始紀錄不刪除，並可取消勾選以比較結果。

網頁預設門檻為 40 人，可選 1／2 小時健身視窗；已移除每格至少 3 天的限制，有一天完整有效的資料即可顯示。樣本天數仍保留，一天的結果只代表那一天；原本的視窗完整度檢查持續套用。近 7／30 天從台北的今天往回算，沒有紀錄的日期不會補零。頁尾的預測區僅為開發中預告，尚未提供預測結果。桌面分析指令仍使用原本的一小時規則。

桌面小視窗的配色已收進標題列的小色點／箭頭按鈕，點開才顯示四個既有主題與 **Custom color…**。自訂色盤保持固定，飽和度只改變預覽與選取的顏色；預覽色號欄可輸入 RGB HEX（`#RRGGBB`，也接受省略 `#`），按 Apply 才保存。程式自動搭配有對比的文字及曲線；此模式不顯示花朵等裝飾。也可從右鍵選單開啟。標題列另有 GIF 開關，隱藏動畫後人數與圖表繼續更新，且開關狀態會保存。更新後請重啟小視窗一次。
