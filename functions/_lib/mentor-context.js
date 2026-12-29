import { accountMetrics, tradesForAccount } from "../../src/app/model.js";
import { profile, mentorSummary } from "../../src/app/mentor.js";
import { countsAsTrade } from "../../src/trade.js";
import { firmGuide } from "../../src/app/firm-guide.js";

// No dynamic query, lookup tool or owner field comes from the model. Never
// forward raw rows. The selector only narrows a verified owner's journal.
export async function journalContext(db, user, scope, accountId) {
  if (scope === "question") return {};
  const accounts = [], trades = [], txns = [];
  const records = {day:0, review:0, plan:0, habit:0};
  let cursor = "";
  do {
    const {results} = await db.prepare(`SELECT id,kind,
      CASE kind
        WHEN 'trade' THEN json_object(
          'account',data->>'account','date',data->>'date','entryTime',data->>'entryTime',
          'exitTime',data->>'exitTime','entry',data->>'entry','stop',data->>'stop',
          'instrument',data->>'instrument','contracts',data->>'contracts',
          'netPnl',data->>'netPnl','excludeFromStats',data->>'excludeFromStats','backtest',data->>'backtest')
        WHEN 'txn' THEN json_object('accountId',data->>'accountId','type',data->>'type',
          'amount',data->>'amount','pending',data->>'pending','date',data->>'date')
        WHEN 'account' THEN json_remove(data,'$.notes')
      END AS data FROM items
      WHERE user_id=?1 AND deleted=0 AND id>?2
      AND kind IN ('account','trade','txn','day','review','plan','habit')
      ORDER BY id LIMIT 500`).bind(user,cursor).all();
    for (const {kind,id,data} of results) {
      if (Object.hasOwn(records,kind)) { records[kind]++; continue; }
      const row = JSON.parse(data);
      if (!row || row.deleted) continue;
      if (kind==="account") accounts.push({...row,id});
      if (kind==="txn") txns.push({...row,id,amount:Number(row.amount)||0});
      if (kind==="trade" && ![true,"1","true","TRUE",1].includes(row.backtest)) {
        const netPnl = row.netPnl == null || row.netPnl === "" ? null : Number(row.netPnl);
        trades.push({...row,id,netPnl});
      }
    }
    if (results.length<500) break;
    cursor=results.at(-1).id;
  } while(cursor);
  const account = accounts.find(a=>a.id===accountId && a.firm!=="paper");
  if (scope==="account" && !account) return null;
  const paper = new Set(accounts.filter(a=>a.firm==="paper").map(a=>a.label));
  const live = trades.filter(t=>!paper.has(t.account));
  const metrics = account && accountMetrics(account,live,txns);
  const guide = account && firmGuide(account,metrics.phase);
  const selected = account ? tradesForAccount(account,live).filter(t=>!metrics.from || t.date>=metrics.from) : live;
  const p = profile(selected);
  const financial = txns.filter(t=>!account || t.accountId===account.id && (!metrics.from || t.date>=metrics.from));
  const sum = entries => Number(entries.reduce((n,v)=>n+v,0).toFixed(2));
  const valid = selected.filter(t=>countsAsTrade(t) && Number.isFinite(t.netPnl));
  const wins = valid.filter(t=>t.netPnl>0);
  const lossCount = valid.filter(t=>t.netPnl<0).length;
  return {
    ...mentorSummary(p,metrics),
    scope, stage:metrics?.phase,
    // Published guidance only, never a user's notes, labels or custom rule strings.
    ...(guide && scope==="account" ? {ruleContext:{
      policy:guide.note || undefined,
      bestDayLimitPct:Number(metrics.consistencyLimit)||undefined,
      minimumDays:Number(metrics.minDays)||undefined,
      drawdownUSD:Number(metrics.rules.dd)||undefined,
      minimumRequestUSD:Number(metrics.rules.minPayout)||undefined,
      cycleCapUSD:Number(metrics.rules.payoutCap)||undefined,
      reviewRequired:!!metrics.rules.reviewPayout,
    }} : {}),
    estimatedDailyLossRoomUSD:metrics?.missingPnl ? undefined : metrics?.dllRoom,
    winningDayMinimumUSD:metrics?.phase==="funded" ? Number(metrics.rules.winningDayMin)||undefined : undefined,
    evaluationTargetUSD:metrics?.phase==="eval" ? metrics.target : undefined,
    wins:wins.length, losses:lossCount, closedResults:valid.length,
    tradeNetUSD:valid.length ? sum(valid.map(t=>t.netPnl)) : undefined,
    payoutsUSD:sum(financial.filter(t=>t.type==="Payout" && !t.pending).map(t=>t.amount)),
    transactionCount:financial.length,
    ...(account ? {} : {accountCount:accounts.filter(a=>a.firm!=="paper").length,recordCounts:records}),
  };
}
