# Tradovate capture • experimental desktop companion

This optional local program reads matched futures fills from an authorized Tradovate API account every 30 seconds. It has no order endpoints. A TradingView order appears only when it executes in that same connected Tradovate account. TradingView Paper Trading and NinjaTrader instead support file imports. No API access is included with Floe.

1. Use Node 22 or newer. Create an empty, private, dedicated folder outside any shared or cloud-synced location. Use different folders and journal labels for simulation and live accounts. Keep the generated CSV private.
2. In Recorder, choose Review CSV or watch a folder, Tradovate, the exact API account name and UTC. Choose Watch folder and select that empty folder. Keep the Recorder tab and receiving Floe journal open. Do this before starting the companion. Existing files only import when changed.
3. From the project or companion folder in PowerShell, run the following with your account name and private folder. Use an authorized, temporary Tradovate access token with minimum read access. Never enter your password, client secret, session cookie or API key here. Do not send your token to Floe or paste it into a chat.

```powershell
$secret = Read-Host "Tradovate access token" -AsSecureString
try {
  $env:FLOE_TRADOVATE_TOKEN = [System.Net.NetworkCredential]::new("", $secret).Password
  node ./scripts/tradovate-capture.mjs demo "Sim101" "$HOME/Floe-demo"
} finally {
  Remove-Item Env:FLOE_TRADOVATE_TOKEN -ErrorAction SilentlyContinue
  $secret.Dispose()
}
```

Start with demo. Use live only for an authorized live account after comparing demo records against the broker statement. No credentials are stored by the program. The token is passed through the child process environment. End with Ctrl+C, then stop watching in Recorder. On a network, authorization or rate-limit error the companion stops. Restart with a valid token. Reconcile any missing records with a Performance CSV using the same account label.

The first snapshot includes all available active matched pairs for this account. Only supported exact contracts with both fills and distinct times are included. Partial exits remain individual matched pairs. USD P&L uses the contract point value before commissions. No historical backfill, automatic corrections or cancellation reversals are guaranteed. Verify skipped pairs and corrections manually. The companion is separate from the Store package. Live connectivity has not yet been verified with a funded account.

## Journal connections

Open [Connections](https://floejournal.com/app#connections) for file previews without Recorder. Choose the executing broker for linked charting accounts. Match the report time zone and use the same account label across imports. Check fees against the statement. A second upload checks saved execution IDs. Stop automatic checks before changing journals. Stopping leaves saved trades in place.

TopstepX API users can connect from the production journal and preview an account before starting minute checks. Each account requires confirmation. Keep the page open. Closing or refreshing ends checks and the browser may throttle background tabs. The journal skips ambiguous matches and pauses for discrepancies. Use trade exports for older or unmatched positions.

Tradovate sign-in stays off until the operator has a registered OAuth application with callback https://floejournal.com/api/tradovate and read access. Configure TRADOVATE_CLIENT_ID and TRADOVATE_CLIENT_SECRET as server-only Pages secrets. The endpoint also requires a dedicated BROKER_SESSIONS D1 binding with the schema in broker-sessions.sql. Provisioning and production migration require separate approval. Keep TRADOVATE_ENABLED off until broker staging checks, identity-token verification and partner approval are complete. Never put client secrets in Vite variables, the extension or source control. Account checks renew access for up to 12 hours after sign-in when the broker supplies a refresh grant. Expired, oversized or revoked grants may require earlier sign-in. Demo and live use the production authorization server and separate data endpoints. Verify the account and review the available closes before starting sync. The API snapshot can cover less history than the selected window. Use Performance exports for backfill. The local companion imports the same reader from the repository and needs no OAuth client secret.
