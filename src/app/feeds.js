import { executionSymbol, POINT_VALUE } from "../../extension/symbols.js";
import { validPair,reviewPairs } from "../../extension/performance.js";
import { fromRecorder } from "../closed-trades.js";

// Keep the actual close and both leg IDs. Never invent a price for a position
// carried into the selected window or use a continuous ticker as its expiry.
export function projectRows(legs,contracts,account) {
  const books=new Map(),pairs=[],ids=new Set();
  let skipped=0;
  const sorted=legs.filter(t=>t.accountId===account.id && !t.voided)
    .sort((a,b)=>Date.parse(a.creationTimestamp)-Date.parse(b.creationTimestamp) ||
      Number(a.profitAndLoss===null)-Number(b.profitAndLoss===null) || a.id-b.id);
  for(const leg of sorted){
    if(!Number.isSafeInteger(leg.id) || ids.has(leg.id))throw Error("Conflicting execution IDs. Refresh the broker report.");
    ids.add(leg.id);
    const ref=leg.contractId;
    const symbol=executionSymbol(contracts.get(ref));
    const at=Date.parse(leg.creationTimestamp);
    if(!symbol?.contract || !Number.isFinite(at) || !Number.isSafeInteger(leg.size) || leg.size<=0 ||
       ![0,1].includes(leg.side) || !Number.isFinite(leg.price) || leg.price<=0){
      books.delete(ref);skipped++;continue;
    }
    if(!books.has(ref))books.set(ref,[]);
    const book=books.get(ref);
    if(leg.profitAndLoss===null){
      book.push({...leg,at,remaining:leg.size});
      continue;
    }
    // A closing leg belongs to one opening lot. Only use a uniquely
    // reconcilable price and quantity, including the broker's gross P&L.
    const options=book.filter(o=>o.remaining>=leg.size && o.side!==leg.side && o.at<at &&
      Math.abs((leg.price-o.price)*(o.side===0?1:-1)*leg.size*POINT_VALUE[symbol.instrument]-leg.profitAndLoss)<.005);
    if(options.length!==1 || !Number.isFinite(leg.profitAndLoss)){
      skipped++;
      book.length=0;
      continue;
    }
    const entry=options[0];
    entry.remaining-=leg.size;
    const long=entry.side===0;
    const fee=t=>Number(t.fees||0)+Number(t.commissions||0);
    const cost=fee(leg)+fee(entry)*leg.size/entry.size;
    const row={kind:"pair",provider:"ProjectX",name:account.name,symbol:symbol.contract,instrument:symbol.instrument,
      qty:leg.size,buyId:(long?"e.":"x.")+leg.id,sellId:(long?"x.":"e.")+leg.id,
      buy:long?entry.price:leg.price,sell:long?leg.price:entry.price,
      bought:long?entry.at:at,sold:long?at:entry.at,side:long?"Long":"Short",observed:at,
      pnl:leg.profitAndLoss,reportedFee:Math.round(cost*100)/100,time:new Date(at).toISOString()};
    if(validPair(row))pairs.push(row);else skipped++;
  }
  return {pairs,skipped};
}

// Only the browser talks to TopstepX. Authentication and account requests
// are intentionally limited to these paths. Nothing is saved to web storage.
export async function projectLogin(userName,apiKey,request=fetch){
  let token;
  const post=async(path,body)=>{
    const res=await request("https://api.topstepx.com/api/"+path,{
      method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
      body:JSON.stringify(body),credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(20000)
    });
    if(!res.ok)throw Error("TopstepX request failed ("+res.status+"). Check API access or reconnect.");
    const result=await res.json();
    if(!result.success || result.errorCode!==0)throw Error("TopstepX declined the request. Check credentials and account access.");
    return result;
  };
  token=(await post("Auth/loginKey",{userName,apiKey})).token;
  userName=apiKey=null;
  if(!token)throw Error("No TopstepX session returned.");
  const accounts=(await post("Account/search",{onlyActiveAccounts:true})).accounts.map(({id,name})=>({id,name}));
  const contracts=new Map();
  return {accounts,async load(account,startTimestamp){
    const {trades}=await post("Trade/search",{accountId:account.id,startTimestamp});
    if(trades.length>5000)throw Error("Shorten the date range to review fewer than 5,000 legs.");
    for(const ref of new Set(trades.filter(t=>!t.voided && t.accountId===account.id).map(t=>t.contractId))){
      if(!contracts.has(ref)){
        const {contract}=await post("Contract/searchById",{contractId:ref});
        if(contract?.id!==ref)throw Error("Unable to verify a contract. Try again.");
        contracts.set(ref,contract.name);
      }
    }
    return projectRows(trades,contracts,account);
  }};
}
// Serialize cookie changes across tabs. Simultaneous account checks can
// each see an expired access token, but only one may rotate the grant.
export async function tradovate(action,params={}){
  const locked=fn=>globalThis.navigator?.locks
    ? navigator.locks.request("floe-tradovate-session",fn) : fn();
  if(["stop","start"].includes(action))return locked(()=>brokerRequest(action,params));
  const result=await brokerRequest(action,params);
  if(!result.renew)return result;
  await locked(()=>brokerRequest("renew",{sessionId:result.sessionId}));
  const retry=await brokerRequest(action,params);
  if(retry.renew)throw Error("Reconnect to Tradovate to continue.");
  return retry;
}
async function brokerRequest(action,params){
  const r=await fetch("/api/tradovate",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,...params}),redirect:"error",signal:AbortSignal.timeout(35000)});
  if(r.status===409 || (action==="status" && r.status===404))return r.json();
  if(!r.ok)throw Error("Tradovate is unavailable. Reconnect or import a Performance report.");
  return r.json();
}
export function tradovateFeed({accounts,environment,sessionId}){
  return {accounts,environment,async load(account,start){
    const {csv,skipped}=await tradovate("snapshot",{sessionId,environment,account:account.name,accountId:account.id});
    const report=reviewPairs(csv,account.name,"UTC","Tradovate");
    return {pairs:report.pairs.filter(r=>r.observed>=Date.parse(start)),skipped:skipped+report.issues.length};
  }};
}

function fingerprint(t){
  return JSON.stringify([String(t.account).split(" · ").at(-1).trim().toLowerCase(),t.contract,t.dir,
    +t.contracts,+t.entry,+t.exit,Date.parse(t.exitAt)]);
}
export function reconcile(rows,existing){
  const known=new Map(existing.map(t=>[t.id,t]));
  const signatures=new Map(existing.filter(t=>t.exitAt && t.contract).map(t=>[fingerprint(t),t]));
  const fresh=[],conflicts=[];
  let duplicate=0;
  for(const row of rows){
    const trade=fromRecorder(row)?.trade;
    if(!trade)throw Error("Invalid execution details. Check your account and report format.");
    const old=known.get(trade.id), match=signatures.get(fingerprint(trade));
    if(old){
      if(old.contract!==trade.contract || old.dir!==trade.dir || +old.netPnl!==trade.netPnl || +old.contracts!==trade.contracts || +old.entry!==trade.entry ||
         +old.exit!==trade.exit || (old.entryAt && Date.parse(old.entryAt)!==Date.parse(trade.entryAt)) || (old.exitAt && Date.parse(old.exitAt)!==Date.parse(trade.exitAt)))
        conflicts.push(trade);
      else duplicate++;
    }else if(match && match.account!==trade.account)conflicts.push(trade);
    else fresh.push({row,trade});
    known.set(trade.id,trade);
  }
  const blocked=new Set(conflicts.map(t=>t.id));
  return {fresh:fresh.filter(item=>!blocked.has(item.trade.id)),conflicts,duplicate};
}
