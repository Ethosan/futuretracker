# Floe

The mark is the iceberg: an equity curve climbs its peak, with the larger part under the water. It is `public/icon.svg`, and it is the only mark: app, landing page, browser extension and README all use it. Keep it clear at toolbar scale.

## Classic layout and extension

Use #0b0c0e for the workspace, #131517 for panels and #c8f56a for selection and primary actions (the extension uses the icon's blue, #0b6fe8, instead). Reserve mint and coral for signed results. Pair color with signs or text.

Use a compact sans serif for navigation, numbers and headings. Set short labels and dates in DM Mono with tabular figures. Use the fine dot grid only behind the work area. Keep rules thin, corners tight and shadows confined to overlays. Show state in words and keep keyboard focus visible. Respect reduced motion.

Open on the monthly calendar with account and stage filters visible. Show actual journal results, weekly totals and the selected session. The line traces daily cumulative journal P&L from zero. The ring distinguishes wins, losses and flat closes. Keep receiver state distinct from last delivery. Connections use a smoked glass dialog with one task per page.

## The app at `/`

Light first, in the style of the ZiziDesk landing page. A cool grey ground (#f3f4f8) with a fine dot grid and soft drifting light in blue, mint and peach, which follows the pointer on desktop. Headlines are heavy, ink dark and tightly set; small labels are mono capitals with wide spacing. Panels are frosted white with thin lines, and key cards sit in a soft outer frame. Primary buttons are a solid blue (#3b5fe0); the blue to teal gradient marks the selected tab. No purple. Blocks fade up as they scroll into view. Home is a calm trading desk: market clock, month P&L over a bare curve, and accounts as cards with Activity-style rings (green to red for drawdown room, blue for target, teal for payout). Text is kept to labels and numbers; notes sit behind a small (i). Mint and coral stay for signed results, always with a sign. Inter for text. Dark is available in Settings but never the default.

Nothing is wider than the phone: every row can shrink, text wraps or ends in an ellipsis, filters wrap or use segmented controls, and pinch zoom is off. Phones get a floating glass tab bar and a log button; wide screens get a sidebar. The account dashboard is a table on wide screens and two-line rows on phones. Screens fade in; sheets slide up on phones and sit centred on desktop; motion is off under reduced motion.

### Frost v2 (0.5)

- Light only. Background #f2f6fb to #e9eff6, one soft cyan light in the top corner that drifts slowly and never sits behind text.
- Panels are near-solid white (82 to 86%) with a white border, a soft blue-grey shadow and at most 14px blur. Only the Home P&L card has the diagonal reflection.
- Geist 400/500/600 with tabular numbers. Ink #0f2236, secondary #3d4f63. One accent blue #0b6fe8; green #0f7a55 and red #b3361f for P&L; amber #9a4410 only for warnings.
- Rings everywhere: outer green drawdown room, middle blue profit target (evaluation) or payout threshold (funded), inner orange payout progress.
- Home: greeting and date with a New York clock chip, the P&L for Day, Week or Month over its curve, then accounts sorted into Need care, Payout ready and On track (four rows at most), then Today folded.
- Accounts: Spent, Paid out and Net; search by firm, size or number; All, Evaluation or Funded; pinned ring cards; one folder per firm, worst news first; closed accounts folded at the end. Pin an account from its page.
- Twin accounts are told apart by the last four digits of the account number.

### Frost v3 (0.6)

- Motion: buttons and links press to 97%; segmented controls have one sliding thumb; the P&L counts to its new value and the curve draws in when the period changes; drag across the curve to see the running total on any day; the New York countdown ticks every second. Today, firm folders and account rows open and close smoothly. All of it stops under Reduce Motion.
- Home shows a thin health bar (at risk, payout ready, on track) over the three tiles. "Need care" is now "At risk".
- Accounts: search and tabs stay pinned at the top while you scroll. Tap a row to open it in place: drawdown room, profit target or payout threshold, payout progress, and Log a trade or Request payout, plus See rules.
- Edges: 20px from the sides everywhere, clear of the notch; the bar sits 20px in and the page ends above it and the plus button.
- Loading shows rows the same size as the real ones; when the sheet can't be reached, a line says your changes are kept on this phone, with Retry.
- Day note: grade the day, mark a day you sat out, and keep a plan and how it went. Open it from Today on Home or from any day in the Trades calendar (days with a note show a dot). Insights can split trades by the day's grade.
- Saved plans: rules you enter by hand for a plan the app doesn't know are saved with both stages and the payout rules, and fill the next account of that plan, including ones the extension sets up. They're listed in Settings.

### 0.7: five new features

- Copied trades: fills with the same instrument and side, entered in the same minute on two or more accounts, show as one line ("MNQ long, 9:42 AM, copied to 5 accounts", total and each) that opens to the accounts. A switch on Trades shows every fill instead. Home's Today uses the same rows, with All trades and Check in.
- Money (from the Accounts money strip): Payouts shows Ready now, an estimate for the next two weeks, a 14-day strip with dots on payout days, and one row per account with the amount after split and cap and a Request button when ready. Cost per account shows what each account cost, what it paid you and how many times it paid itself back.
- Rule alerts (More > Alerts): near the daily loss limit, low drawdown room, consistency before a payout, payout ready and evaluation passed, each with a switch and a threshold, plus quiet hours that never hide a broken rule. A lock-screen preview follows your settings. Alerts come from the app itself (no push server), once a day per account and rule.
- After-close check-in: after New York's 4 PM close on a day you traded, a short sheet asks whether you followed your plan (required), how it felt and one thing to remember, then shows your streak and the week. Also from Home's Today. Insights can split trades by it.
- Add account: firm chips, plan cards (the library plus "Saved by you"), a rules summary you can tap to edit, where the rules came from, and switches to save the plan and to set up new accounts on it by themselves when the extension brings them in.

## 0.8 Smart help

Four things that work themselves out, each with its own switch under Settings > Smart help:

- **Size limit for today**: on each account's row and page, the contracts one full stop can take without passing the daily loss limit or the drawdown floor, capped by the firm's contract limit. Risk per contract comes from logged stops, else usual losses.
- **Habit tags**: Revenge (back in within 15 minutes of a loss, same size or more) and Overtrading (past twice your usual day). Spotted tags wait in a review sheet (one row per trade idea, copies together) with Approve all, unless "Review tags first" is off. Dismissed tags never count. Approved tags show in Insights > Behaviour.
- **Worst-hours warning**: one line on Home while futures are open and you're in an hour where you've won 35% or less of your last trades (8 or more).
- **Monday recap**: one line on Home on Monday and Tuesday, opening a short sheet; put away once opened.

Home shows at most one smart line, and the review prompt sits with the other small jobs as a pill.
