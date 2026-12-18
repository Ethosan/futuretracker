<img src="public/icon-512.png" width="88" alt="Trade Journal logo: a lime line chart rising to the top right">

# Trade Journal

A futures trading journal for MES, MNQ, MGC and XAUUSD. Log each trade with its setup, what you felt and what you did wrong, and the R multiple works itself out as you type. The stats then show which setups hold up and what each mistake costs, so the inconsistency stops being a guess. Trades save to your own Google Sheet or this device, and it works offline. Installable as a PWA, with a demo mode.

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google_Sheets-34A853?logo=googlesheets&logoColor=white)
![Netlify](https://img.shields.io/badge/Netlify-00C7B7?logo=netlify&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-5A0FC8?logo=pwa&logoColor=white)

<p align="center">
  <img src="docs/screenshots/stats.png" width="24%" alt="Stats: 124 trades, 43% win rate, net P&L, expectancy, profit factor, streaks and drawdown">
  <img src="docs/screenshots/mistakes.png" width="24%" alt="What mistakes cost: trades with a mistake lost $1,981 over 39 trades, trades without one made $1,717 over 85, then the cost of each mistake">
  <img src="docs/screenshots/charts.png" width="24%" alt="Charts: cumulative P&L from May to October, and win rate by strategy">
  <img src="docs/screenshots/heatmap.png" width="24%" alt="Heatmap: a daily P&L calendar from May to October, green for profit and red for loss">
</p>
<p align="center"><sub>Stats, what mistakes cost, charts, and the daily P&L heatmap. Shown with the built-in demo data.</sub></p>

## At a glance

| | |
| --- | --- |
| **Live** | https://futuretracker.ethantam.dev |
| **Demo** | https://futuretracker.ethantam.dev/?demo |
| **Hosting** | Netlify site `futuretracker`: build `npm run build`, publish `dist` (set in `netlify.toml`) |
| **Data** | Your own Google Drive (Google sign-in, `drive.file` scope), a Google Sheet through your own Apps Script, or this device (`localStorage` / IndexedDB) |
| **Run locally** | `npm install && npm run dev`, then open http://localhost:5173 (add `?demo` for demo data) |
| **Source** | [gitlab.com/eatentam/futuretracker](https://gitlab.com/eatentam/futuretracker). Read-only mirror: [github.com/Ethosan/futuretracker](https://github.com/Ethosan/futuretracker), which GitLab updates on every push |

Settings (names only): `VITE_GOOGLE_CLIENT_ID` (optional), the Google OAuth client ID. Without it the build uses the ID the live site has always used. Its authorised JavaScript origins in Google Cloud Console must include the live address.

> **About this source.** The original source was only on GitHub, and that account was suspended in October 2026. This code was rebuilt on 19 Oct 2026 from the live site's built files. The account came back on 28 Oct 2026, and the original source is now kept on the tag [`archive/github-main-2026-10-17`](https://gitlab.com/eatentam/futuretracker/-/tree/archive/github-main-2026-10-17) for reference; `main` (this rebuild) is the one to work on. The names, comments and file layout are new, but the behaviour is the same: the rebuilt app was checked against the live one in demo mode, screen by screen (139 screens, including charts pixel for pixel, logging a trade, and the first-run setup screen), with no differences.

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

### Import TradeSystem history

Open [Import all historical trades](https://futuretracker.ethantam.dev/?connect=history#trade-log) from the extension or choose **Connect trades → TradeSystem** outside demo mode. Use the same account ID as automatic capture. Paste one page of complete rows or add multiple TXT or TSV files, one page per file. You can also prepare CSV files using this format with Eastern exit dates and times, positive whole quantities and signed dollar amounts.

```csv
symbol,side,day,time,qty,pnl
MES,SHORT,2026-07-14,09:04:03,1,-6.25
```

Blank dates include all supplied history. Both bounds use inclusive device-local exit dates. Check the new count, net P&L and skipped rows before importing. The importer checks saved IDs again before writing. Overlapping files are matched by trade ID. Identical closes within one file can represent separate fills, so do not paste a page twice into one block. Stop between batches and retry with the same inputs to skip completed rows. This tool only reads the data you supply and does not fetch hidden pages.

### FutureTracker browser extension

On TradingView, click the extension and choose **Chart panel** or **Snapshot**. Snapshot includes the entire visible tab. Drag the title to move the panel. Enter your levels and choose **Review in journal**. Check the account and fills before saving. This works without enabling the TradeSystem receiver. The panel reads no live prices and submits no orders.

#### TradeSystem authorized testing

[TradeSystem terms](https://tradesystem.io/terms) prohibit scraping. Obtain explicit authorization from TradeSystem before using automatic table reading. The signed-in layout has not been verified. This is an experimental, read-only adapter.

1. [Download the extension](https://futuretracker.ethantam.dev/futuretracker-extension.zip) and extract it into a permanent folder. Open `chrome://extensions` or `edge://extensions`, enable Developer mode, choose **Load unpacked** and select the folder containing the manifest. To update, replace the files in that folder and click **Reload** on the extension. In the same browser profile, refresh the production journal outside demo mode. Under **Connect trades → Browser extension**, select **Test connection**. The extension page shows the version, receiver state and pending trades. Receiver on only confirms the journal is listening. Confirm the row count in the extension and last delivery in the journal. This tests the browser link without sending trade data. Choose **Receive closed trades automatically** to start now and resume when the journal opens on this device. Only one tab receives at a time. Switch it off to forget the preference. For temporary delivery use **Receive in this tab** alone. Changing journal storage resets automatic receiving.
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
| `netlify.toml` | Build settings and security headers |

There is no server of its own: trades go straight from the browser to the store you picked.

## Getting started

```sh
npm install
npm run dev      # http://localhost:5173, add ?demo for demo data
npm run build    # production build in dist/
```

Needs Node 22 (the version Netlify builds with). To deploy, connect the repository to Netlify; `netlify.toml` already sets the build command and publish directory.

## Legal

See the [privacy policy](public/privacy.html) and [terms](public/terms.html). Released under the [MIT License](LICENSE).

## Security

Found a security problem? See [futuretracker.ethantam.dev/.well-known/security.txt](https://futuretracker.ethantam.dev/.well-known/security.txt), or email contact@ethantam.dev.
