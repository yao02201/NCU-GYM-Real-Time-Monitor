# Independent collection clock

Cloudflare Cron → GitHub `workflow_dispatch` → official feed → CSV commit → Pages.

- Primary: **09:03, 09:33, … 20:33 Taipei**, every 30 minutes.
- GitHub backup: **09:13, 09:43, … 20:43 Taipei**.
- Both paths share half-hour deduplication. Retries never invent or backdate readings.
- The clock runs without a browser or the owner's computer. Pushing these files to GitHub alone does **not** enable the Cloudflare clock.

## Activate in your Cloudflare account

Use Workers Free; this clock needs no database or custom domain. Cron changes may take up to 15 minutes to propagate.

1. Create a GitHub **fine-grained personal access token** restricted to `NCU-GYM-Real-Time-Monitor`, with **Actions: write** only. Choose an expiry and renew the secret before it expires. Do not reuse a broad login token.
2. From this directory, run `npx wrangler login`.
3. Run `npx wrangler secret put GYM_GITHUB_TOKEN`. Paste the token at the hidden prompt; if asked, allow creation of `i-gym-collector-clock`.
4. Run `npx wrangler deploy`.
5. Verify Cloudflare → Worker → Settings → Cron Triggers shows `3,33 1-12 * * *`. After an invocation, verify a **workflow_dispatch** run in GitHub, the CSV commit, and the published `data/manifest.json`.

The token stays in Cloudflare's secret store. There is no public trigger endpoint. Temporary failures retry up to three times; persistent failures are visible in Worker logs.

## Verify from the repository root

```sh
node --test tests/collector_trigger.test.mjs
python -m unittest discover -s tests -p test_web_data.py -v
```

A dispatch confirms GitHub accepted a request; the workflow must still complete and publish successfully.

## Data resolution

Cloud observations are half-hour snapshots. The calendar shows isolated observations as points when gaps are long. Comfortable-hour statistics keep their coverage requirements. Keep the desktop recorder running for minute-level history.

**中文：** 雲端每 30 分鐘啟動既有收集流程，GitHub 排程作備援；同一半小時最多新增一筆。必須完成 Cloudflare 登入、專案限定的 Token 設定與部署，獨立排程才會啟用。每 30 分鐘的觀測不足以判定完整一小時的舒適率，統計不會補造資料。

References: [Cloudflare Cron](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [GitHub dispatch permissions](https://docs.github.com/en/rest/actions/workflows#create-a-workflow-dispatch-event).
