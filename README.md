<img src="public/icon.svg" width="96" alt="Floe icon: an equity curve climbing an iceberg, with the larger part under the water">

# Floe

A futures trading journal built around prop firm accounts. See how much room each account has left, what its rules allow today and when a payout is due, then log the trade behind it. Trades save to your own Google Drive or this device, and it works offline. Install it from the browser, or try the demo first.

**[floejournal.com](https://floejournal.com)** · [Demo](https://floejournal.com/?demo) · [About Floe](https://floejournal.com/landing)

Open a trade and choose **Share trade** for a landscape (16:9) or rounded square (1:1) 4K PNG or, on supported browsers, a six-second video with optional ambience. **Originals** includes supplied images and two silent excerpts of real NASA footage, [ISS aurora](https://svs.gsfc.nasa.gov/31281/) and [SDO solar flare](https://svs.gsfc.nasa.gov/14497/). **Feed** includes moving scenes. **Art** groups stills by Anime, Nature, Films, Cars and Fine art. Changing the background keeps the selected shape. Adjust the vertical crop to frame tall images. Rounded square PNGs have transparent corners. Videos use a dark matte. Backgrounds scale to fit your export, with text and candles drawn at the output resolution. **Floe** has the journal landscapes. **Yours** saves photos and muted video backgrounds in this browser. Pause a background to choose a still. Add a stop and contract count to show net return in R. Shared files omit account names and journal notes.

**Trade candles** accepts a one-minute CSV for the exact traded contract. Use ISO timestamps with a UTC offset and columns `Timestamp,Open,High,Low,Close`. LSEG field names also work. Check the UTC window and whether timestamps label the start or end of a bar. With a configured LSEG Data Library for Python session, copy the trade-specific query from **Get bars from LSEG Workspace**, run it locally, then import its CSV. Only share data you have rights to publish.

Floe checks both fills against the corresponding candle ranges, groups longer trades into larger intervals and saves the chart in this browser. It cannot verify the contract expiry from a root ticker alone. Without matching data the card shows the trade figures without a chart.

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?logo=googlesheets&logoColor=white)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare_Pages-F38020?logo=cloudflarepages&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)

<p align="center">
  <img src="docs/screenshots/home.png" width="24%" alt="Home: market hours, this month's profit and loss, and what needs a look">
  <img src="docs/screenshots/accounts.png" width="24%" alt="Accounts: every prop firm account with its balance and room left">
  <img src="docs/screenshots/trades.png" width="24%" alt="Trades: the log grouped by day">
  <img src="docs/screenshots/insights.png" width="24%" alt="Insights: net profit, win rate, profit factor and the equity curve">
</p>
<p align="center"><sub>Home, accounts, trades and insights. Shown with the built-in demo data.</sub></p>

## At a glance

| | |
| --- | --- |
| **Live** | https://floejournal.com |
| **Demo** | https://floejournal.com/?demo |
| **Hosting** | Cloudflare Pages project `floe` (custom domain floejournal.com; www.floejournal.com redirects to it): build `npm run build`, publish `dist`, headers in `public/_headers` |
| **Email** | contact@floejournal.com, Cloudflare Email Routing (forward only; Floe sends no mail of its own) |
| **Older addresses** | Redirect to https://floejournal.com with the original path. |
| **Data** | Your own Google Drive (Google sign-in, `drive.file` scope), a Google Sheet through your own Apps Script, or this device (`localStorage` / IndexedDB) |
| **Run locally** | `npm install && npm run dev`, then open http://localhost:5173 (add `?demo` for demo data) |
| **Source** | [Floe on GitLab](https://gitlab.com/eatentam/futuretracker). Read-only mirror: [Floe on GitHub](https://github.com/Ethosan/futuretracker), which GitLab updates on every push |

Settings (names only): `VITE_GOOGLE_CLIENT_ID` (optional), the Google OAuth client ID. Without it the build uses the ID the live site has always used. Its authorised JavaScript origins in Google Cloud Console must include `https://floejournal.com`, or Google sign-in is refused there.

> **About the name.** Your Google Sheet is still named "Trade Journal", because the app finds it by that name. "This device only" trades belong to the address they were saved at. Redirects do not migrate local data. If you have a backup, import the CSV in the classic trade log and choose **Restore accounts and payouts** in Settings.

> **About this source.** The original source was only on GitHub, and that account was suspended in October 2026. This code was rebuilt on 19 Oct 2026 from the live site's built files. The account came back on 28 Oct 2026, and the original source is now kept on the tag [`archive/github-main-2026-10-17`](https://gitlab.com/eatentam/futuretracker/-/tree/archive/github-main-2026-10-17) for reference; `main` (this rebuild) is the one to work on. The names, comments and file layout are new, but the behaviour is the same: the rebuilt app was checked against the live one in demo mode, screen by screen (139 screens, including charts pixel for pixel, logging a trade, and the first-run setup screen), with no differences.

## The app at `/`

The app at `/` is a rebuild for phone and desktop around prop firm accounts. The previous layout is kept at `/classic.html`, unchanged, and still handles **Connect trades** (TradingView paper imports), split fills and adding screenshots. Links from the extension (`?connect=` and `?draft=`) open in this app: past TradeSystem trades and Recorder on **Connections → TradeSystem**, a chart plan in the trade form. Both views read and write the same journal.

- **Today:** today and this week, account counts, money in and out, accounts that need a look (near a breach, target reached, payout looks eligible), a dashboard that lists every active account (balance, P&L, today, drawdown left, daily loss left, target or payout progress; a table on wide screens, two-line rows on phones), and recent trades.
- **Trades:** one list grouped by day, a month calendar with week totals, or a year of small months with a dot for every trading day. One filter for everything: dates, gamble trades (include, leave out, only), firms, accounts, the stage the account was in when traded, current account status, instruments. Trades without a setup can be tagged one after another with **Tag them**.
- **Accounts:** every account with its firm, plan, size, Account ID (matches the trade's account label), status (not activated, evaluation, passed, funded, live, breached, closed), dates, price paid and how it was paid, resets, fees and payouts. Each account page shows balance, the trailing drawdown floor and room left, daily loss left today, profit target progress, consistency, trading or winning days, payouts, a balance chart and its trades. **Move trades** splits trades logged under one label (like the old "Prop") into the right accounts by date. A firm scorecard shows pass rate, fees, payouts and net per firm.
- **Insights:** seven tabs. **Overview:** net, win rate, profit factor, average R, plan followed, review coverage, curve in dollars or R, payoff, the best day's share, P&L without the best trade, drawdown and recovery, and a breakdown by any of 23 dimensions. **Time:** a weekday by hour map on this device's clock or New York's, best and worst windows, and day, hour, session and hold time tables with how often the plan was followed. **Setups:** each setup's P&L, win rate, average R and adherence, and grades. **Behavior:** followed versus broke the plan, planned versus gamble, mistakes, feelings and confidence. **Weekly:** every week added up, with a reflection (what worked, what needs work, lesson, focus) saved per week. **Compare:** two to four accounts side by side with their curves on one chart. **Money:** fees and payouts, net cash and the last twelve months.
- **Log a trade:** account, instrument, side, size, entry and exit (or just the P&L), times, session (suggested from the entry time), gamble switch, whether the plan was followed, a grade, location, conditions, confidence, feelings, setup, mistakes and notes. Editing a trade keeps its recorded P&L unless prices, size or fees change. The trade view shows each fill, hold time, planned and actual R, and gross against fees.

### Home and less text (0.4)

- **Home** sits in the middle of the phone's tab bar: the futures market's status (holiday closures included), a countdown to New York's 9:30 open or its close in your own time, this month's P&L over a soft curve, up to three warnings or jobs, and every active account as a swipeable card with rings for drawdown room, progress to target and progress to payout. Money in against money out, today's trades (folded) and the last three trades follow. On phones that can, it offers to add itself to the home screen, where it opens full screen and works offline.
- **Warnings** come from each account's rules: close to the drawdown floor (a quarter of the room left), close to the daily loss limit (30% left), or the best day near the consistency cap.
- **Money** shows money in against money out overall and by firm, by month, and the history.
- **Less to read:** captions and helper lines are gone, money shows in whole dollars, filters are one row (a date chip and a filter button), New trade puts account, instrument, side, size and prices first with a tap strip for plan, grade, setup and feeling, and everything else sits under More.

### Automatic

- **Trades from the extension:** with the new app open, closed TradeSystem trades save themselves (Settings, Trades in automatically). The session is filled from the exit time and the default place is added. It uses the same messages as the classic page, and only one tab takes trades at a time.
- **Accounts from their names:** a new account ID that arrives with a name like "vega · Pace Flex C40 50K | 12f45b" becomes a Pace FLEX C40 50K evaluation called Vega, with that plan's rules. The price paid is left blank. Today asks once to check it. Old labels that name a firm, plan and size are read the same way.
- **Off plan:** a gamble, or the "Broke rules" mistake, counts as breaking the plan without marking it.
- **Weeks:** each week's numbers, best setup and costliest mistake are added up; Today offers last week's review.

**Firm presets.** `src/app/presets.js` holds Tradeify, Pace Futures and Lucid Trading plans, sizes, prices and rules, read from each firm's own site on 2026-12-25 (Lucid prices from a third-party list). An account copies its rules when added; edit them on the account if they differ. Regenerate the file when firms change their rules.

**Where accounts are kept.** Trades stay where they always were. Accounts, fees, payouts and settings are "meta" records: in Google mode they go in a `Meta` tab of the same spreadsheet; in Apps Script mode the script needs the new version (`metaLoad`, `metaPut` and `headers` actions; copy it from Settings) and until then they stay on the device; in device mode they stay in this browser. Every journal keeps a local copy and syncs when online, newest edit wins. Two new trade columns, `gamble` and `location`, are added to the end of the sheet's header the first time a trade is saved.

**Moving across.** On first open, the app makes an account for every account label found on your trades and for the old Finance page's stage history, and copies the Finance page's fees and payouts to the new accounts. The originals are left untouched. Accounts made this way say so in their notes; add the firm, plan and size to turn on rule tracking, and rename the old "Prop" account or use **Move trades** to split its trades.

**Trade replay later.** New trades also save `entryAt` and `exitAt`, the exact moments with the device's time zone (for example `2026-03-19T10:58:00+08:00`), so a replay can line executions up with price bars. Replay itself needs a source of historical 1-minute or tick data for MES, MNQ and MGC, which is a paid feed from a data vendor.

**Limits.** Drawdown is worked out from closed trades, so an intraday trailing floor ignores dips in open trades. Payout eligibility is a hint from the published rules, not the firm's own check.

| Path | Purpose |
| --- | --- |
| `index.html`, `src/app/main.js` | New app shell and navigation |
| `src/app/views/` | Today and Trades (`journal.js`), Accounts, Insights, Settings, charts |
| `src/app/sheets/` | Log a trade, add an account or a fee or payout, the filter |
| `src/app/model.js` | Accounts, statuses, rule engine, migration from the old Finance page |
| `src/app/analytics.js` | Filters and breakdowns |
| `src/app/meta.js` | Accounts and payouts storage and sync |
| `classic.html`, `src/main.js` | The classic layout |

## Quick entry

Pick an empty day on the calendar to prefill the date, or open **New trade**. Select Long or Short and enter both fill prices. Enter advances from entry to exit. Ctrl+Enter or Cmd+Enter saves. The next trade reuses the account, instrument and quantity for this session. Prices and direction clear. Use **Split** for multiple fills and expand the sections below for timing, notes and review.

## Calendar and finance

The calendar opens on the latest available trading month. Select a trading day to review the trades or switch to the annual heatmap. Small screens abbreviate large daily totals. The account and stage filters apply across the journal, including trade exports.

In **Finance → Account stages**, choose a named account and assign its original stage with the start date blank. Add another stage with a start date when an account changes. Dates use the journal day. A change applies to the entire day. Unclassified prop trades remain visible under All stages. The Stats page compares accounts and stages.

Record payouts, refunds and costs in Finance using positive USD amounts. The category determines the sign. Cash flow only includes transactions you enter. Avoid entering fees twice. Finance and stage history stay on this browser, separate from trade CSV and Sheets. Export a finance backup before changing devices. Importing replaces that journal’s finance and stage records.

## Connected accounts

Open **Connect trades** outside demo mode. The account filter applies to the log, heatmap, reviews, stats and exports. Use a consistent, distinct account ID for every account. Imported rows use the journal's selected storage.

- **TradeSystem** — Copy your own rows from one account's Trades table, specify the account and import. Paste complete English Trade Explorer rows including Market / direction, Entry ET, Exit, Size, Hold, prices and Journal P&L. The older Trades list with Exit EST or EDT is also supported. Calendar totals cannot recover fills. Yearless rows are interpreted as recent history. Dates use device local time. Reported P&L is preserved while you add notes. Add both fill prices to recalculate.
- **TradingView Paper Trading** — Select the English Balance History CSV with ISO date and local time, realized P&L value, USD currency and Action columns. Use one file per account. Chromium can watch that file while the page is open. Re-export over it to update. Each close including a partial exit is counted separately. Separate fee rows are excluded. No TradingView page access or brokerage credentials are used.

Check results against the platform. Only supported instruments are imported. Identical rows without execution IDs can be ambiguous across pages. Avoid mixing overlapping sources or importing the same activity under different labels.

### Recorder guide

Open Floe with receiving enabled. In TradeSystem, open Recorder and select **Show recording guide**. Choose the destination account. Copy one Trades page and paste it into the guide. Check the results before saving. The guide compares pasted rows with the open journal, lists missing times, prices, MFE and MAE, and suggests the next trade to review. Use **Review** or **Open trade**, copy from Execution intelligence through the replay times, then paste into the guide. Confirm **Add missing details** and use **Back to page** to check progress. Ambiguous matches require review. Closing the guide or reloading TradeSystem clears the checklist. Paste the same page to rebuild it from saved records.

For an incomplete trade, **Show on page** points to a matching Review button as you scroll. Use the directional button to bring an off-screen match into view. If the page layout has changed or several rows match, use the written instructions. The guide locates controls on the current page and only sends the text you paste to Floe. It needs no AI service or clipboard permission. Automatic table capture is a separate opt-in feature.

### Paste TradeSystem trades

In New trade, choose **Paste TradeSystem trades**. Paste a whole Trades page, check the destination and page total, then save. Repeat for the next page. Expanded legs are already included in each trade total. The list only provides exits and results, so entry times and fill prices stay blank.

For a single trade with prices, copy the English Execution section from a single trade, including the replay times under Selected Trade. Paste it, check the account and reported P&L, then save. Without replay times the exit time stays blank. Average prices can include partial ticks.

### Import TradeSystem history

Open [Import all historical trades](https://floejournal.com/?connect=history#trade-log) from the extension or choose **Connections → TradeSystem** outside demo mode (in the classic view, **Connect trades → TradeSystem**). Use the same account ID as automatic capture. Paste one page of complete rows or add multiple TXT or TSV files, one page per file. You can also prepare CSV files using this format with Eastern exit dates and times, positive whole quantities and signed dollar amounts.

```csv
symbol,side,day,time,qty,pnl
MES,SHORT,2026-07-14,09:04:03,1,-6.25
```

Blank dates include all supplied history. Both bounds use inclusive device-local exit dates. Check the new count, net P&L and skipped rows before importing. The importer checks saved IDs again before writing. Overlapping files are matched by trade ID. Identical closes within one file can represent separate fills, so do not paste a page twice into one block. Stop between batches and retry with the same inputs to skip completed rows. This tool only reads the data you supply and does not fetch hidden pages.

### Floe browser extension

[Download Floe Recorder and check installation](https://floejournal.com/extension) in a desktop Chromium browser. Recorder 0.11 can watch a dedicated folder for new or updated single-account CSV reports from Tradovate, TradingView Paper Trading and NinjaTrader. See the [optional read-only Tradovate companion](scripts/tradovate-capture.md) for API-based capture. Recorder also includes a collapsible live risk panel and a frozen snapshot editor on TradingView and Tradovate. Choose Annotate from the popup, place entry and exit marks, add notes or set the entry, stop and target of a risk zone. Zoom and pan to inspect details. Use Objects to move, hide or remove marks. Reopen Edit snapshot in the same panel to revise them before sending. Save PNG exports the whole capture with visible marks. Attach flattens visible marks into the local draft image. Marks are manual and never create executions. Review the full tab for sensitive information before exporting.

**Matched fills (Recorder 0.8+)**. Export a single account’s Tradovate Performance CSV, then open **Review a trade CSV** in the extension. Choose a stable account label and the report’s time zone. Check the exact contracts, prices and dates before queuing selected pairs. The preview runs locally. Queued trades can be delivered immediately to a receiving journal in the same browser profile, including a connected cloud or sheet journal. The CSV itself stays on the device.

Each buy/sell fill pair becomes one record. A position with partial fills can produce several records. Reported dollar P&L may exclude fees. Use the same source and account label for repeat files. Different sources have separate identities, so avoid importing the same trades through multiple platforms. Other USD reports can use the paired CSV columns shown in the extension. Missing expiries, equal timestamps and ambiguous local times require review in the source report.

On TradingView, click the extension and choose **Chart panel** or **Snapshot**. Snapshot includes the entire visible tab. Drag the title to move the panel. Enter your levels and choose **Review in journal**. Check the account and fills before saving. This works without enabling the TradeSystem receiver. The panel reads no live prices and submits no orders.

#### TradeSystem authorized testing

[TradeSystem terms](https://tradesystem.io/terms) prohibit scraping. Obtain explicit authorization from TradeSystem before using automatic table reading. The signed-in layout has not been verified. This is an experimental, read-only adapter.

1. [Download the extension](https://floejournal.com/floe-extension.zip) and extract it into a permanent folder. Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose **Load unpacked** and select the folder containing the manifest. To update, replace the files in that folder and click **Reload** on the extension. In the same browser profile, refresh the production journal outside demo mode. Under **Connect trades → Browser extension**, select **Test connection**. The extension page shows the version, receiver state and pending trades. Receiver on only confirms the journal is listening. Confirm the row count in the extension and last delivery in the journal. This tests the browser link without sending trade data. Choose **Receive closed trades automatically** to start now and resume when the journal opens on this device. Only one tab receives at a time. Switch it off to forget the preference. For temporary delivery use **Receive in this tab** alone. Changing journal storage resets automatic receiving.
2. On TradeSystem open Trade Explorer or the Trades table for one account. Check the detected account and confirm you have explicit permission from TradeSystem. Choose **Start automatic capture** and grant access to that site. Capture resumes there after reload or browser restart when you reopen the updating list. A different or ambiguous account pauses capture. Use **Turn off automatic capture** before changing accounts. If the account cannot be detected, use **Identify account label** and click the single-account label. Manually selected labels support **Watch until reload** only. Never select a combined view. The extension queues trades locally while the journal is closed. Stopping capture does not discard pending trades.
3. Leave the table open and updating. Only rendered rows are available. The first batch includes visible history. Check the popup for skipped rows. Expand **Review pending trades** to check accounts and exits. Select individual rows or all pending trades and confirm **Discard selected** to remove them from the queue. Delivery continues during review. Turn off receiving before reviewing if you need to prevent new deliveries. Discarding cannot recall a delivery in progress. Deleting a journal row does not prevent future re-import.
4. For exit screenshots, filter the journal to that account, select the instrument and share a dedicated permitted chart tab. The entire tab is captured when a fresh matching exit arrives. Keep the chart on that instrument. Changing the journal account stops sharing. Delivery delays, stale timestamps or browser throttling can prevent capture. The extension records reported closes and does not infer fills, stops or targets. The journal uses device-local exit dates, so late ET closes can appear on the next day. For a given account use one history source. Rows with exchange IDs and rows without IDs can overlap.

## Features

- **Log a trade.** Instrument, account, direction, session and market conditions, with several entry legs at different prices. Average fill, P&L, risk and R work themselves out as you type.
- **Mistakes and confidence.** Tag what went wrong (moved stop, FOMO entry, revenge trade…) and how sure you were, and see what each one costs and how your win rate moves with confidence.
- **Stats.** Win rate, expectancy, profit factor, streaks and drawdown, broken down by strategy, session, weekday, instrument, long versus short, hold time and account.
- **Charts, heatmap and review.** Cumulative P&L, win rate by strategy, a daily P&L calendar, and weekly and monthly summaries.
- **Live and prop accounts.** Switch between all accounts, live only or prop only.
- **Your storage.** Google Drive, your own Google Sheet through an Apps Script the setup screen walks you through, or just this device. Screenshots of a trade can go to Drive.
- **Offline.** New trades and edits wait in an outbox and go to your sheet when you're back online.
- **Demo mode.** `?demo` loads the same made-up trades every time (fixed seed); edits only last until the tab closes.

## Architecture

```
Browser (Vite build, service worker) ──▶ one of three stores, chosen at setup:
   ├─ Google Drive / Sheets   Google sign-in, drive.file scope
   ├─ Apps Script web app     your own sheet, your own script (src/apps-script.gs)
   └─ this device             localStorage / IndexedDB
Offline: writes queue in an outbox and replay when the connection is back.
```

| Path | Purpose |
| --- | --- |
| `index.html` | App shell: every screen's markup |
| `src/main.js` | Start-up, navigation between screens |
| `src/views/` | One file per screen: Log Trade, Trade Log, Stats, Charts, Heatmap, Review, the trade panel, and setup/settings |
| `src/trade.js` | Trade maths: average fills, P&L, risk, R, validation |
| `src/stats.js` | Win rate, expectancy, streaks, drawdown and the breakdowns |
| `src/stores/` | Where trades are kept: this browser, Apps Script, and the offline outbox |
| `src/google/` | Google sign-in, the Sheets backend, Drive screenshots |
| `src/demo.js` | The demo data (same trades every time, from a fixed seed) |
| `src/apps-script.gs` | The Apps Script the setup screen tells you to paste into your sheet |
| `src/style.css` | All styles |
| `sw.js` | Service worker. The build adds the list of files to cache and a version in front of it (see `vite.config.js`) |
| `public/` | Icons, manifest, privacy and terms pages, install screenshots |
| `public/_headers` | Security headers on Cloudflare Pages |
| `netlify.toml` | Build settings and security headers for the older Netlify address |

There is no server of its own: trades go straight from the browser to the store you picked.

## Getting started

```sh
npm install
npm run dev      # http://localhost:5173, add ?demo for demo data
npm run build    # production build in dist/
```

Needs Node 22. To deploy, connect the repository to Cloudflare Pages with build command `npm run build` and output directory `dist`. Netlify also works: `netlify.toml` already sets both.

## Legal

See the [privacy policy](public/privacy.html) and [terms](public/terms.html). Released under the [MIT License](LICENSE).

## Security

Found a security problem? See [floejournal.com/.well-known/security.txt](https://floejournal.com/.well-known/security.txt), or email contact@floejournal.com.
