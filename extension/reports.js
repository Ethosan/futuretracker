import { brokerReport } from "./brokers.js";
import { parseCsv } from "./csv.js";
import { executionSymbol } from "./symbols.js";
import { reviewPairs, pairKey, validPair, clock, amount } from "./performance.js";

export function paperClose(name,time,action,pnl,n) {
  if (!/^[\w][\w .#()/-]{0,63}$/.test(name) || typeof name !== "string" ||
      typeof action !== "string" || action.length>500 || !Number.isFinite(pnl) ||
      !Number.isSafeInteger(n) || n<1 || typeof time !== "string") return null;
  const m = /^Close (long|short) position for symbol (\S+) at price ([\d.,]+) for ([\d,]+) (?:units|contracts)\. Position AVG Price was ([\d.,]+)/i.exec(action);
  const t = /^(\d{4}-\d{2}-\d{2})[ T](\d\d:\d\d(?::\d\d)?)$/.exec(time);
  if (!m || !t) return null;
  const parsed = executionSymbol(m[2]);
  const price = s => Number(s.replaceAll(",","").replace(/\.$/,""));
  const qty=price(m[4]), entry=price(m[5]), exit=price(m[3]);
  const date=new Date(t[1]+"T"+t[2]);
  if (!parsed || !Number.isSafeInteger(qty) || qty<1 || !(entry>0 && exit>0) ||
      !Number.isFinite(entry+exit) || !Number.isFinite(+date) ||
      date.getDate()!==Number(t[1].slice(-2)) || date.getHours()!==Number(t[2].slice(0,2))) return null;
  return {kind:"paper",name,time,action,pnl,n,symbol:m[2],instrument:parsed.instrument,
    side:m[1].toLowerCase()==="long"?"Long":"Short",qty,entry,exit,observed:+date};
}

function paperReport(text,name) {
  const [header=[],...data]=parseCsv(text);
  const columns=header.map(s=>s.trim().toLowerCase());
  const indices=["time","action","realized p&l (value)","realized p&l (currency)"].map(k=>columns.indexOf(k));
  if (indices.includes(-1) || new Set(columns).size!==columns.length)
    throw Error("Choose an English TradingView Paper Trading Balance History report.");
  const counts=new Map(),pairs=[],issues=[];
  for (const [i,row] of data.entries()) {
    const [time,action,value,currency]=indices.map(j=>row[j]?.trim()||"");
    if (!/^Close /i.test(action)) continue;
    const pnl=amount(value.replace(/\$\s*/g,""));
    const key=JSON.stringify([time,action,pnl]);
    const n=(counts.get(key)||0)+1;
    const r=currency==="USD" && row.length===header.length && paperClose(name,time,action,pnl,n);
    if (!r) issues.push("Row "+(i+2)+" · Check close, local time and USD amount.");
    else {counts.set(key,n); pairs.push(r)}
  }
  return {pairs,issues,duplicates:0};
}

// NinjaTrader Trade Performance, English USD Trades grid (not Orders).
function ninjaReport(text,name,zone) {
  if(!zone)throw Error("Choose the report time zone.");
  const parseTime=clock(zone);
  const [header=[],...rows]=parseCsv(text);
  const columns=header.map(s=>s.trim().toLowerCase().replace(/[ .#]/g,"").replace(/^marketposition$/,"marketpos").replace(/^quantity$/,"qty"));
  const fields=["instrument","account","marketpos","qty","entryprice","exitprice","entrytime","exittime","profit"];
  if(fields.some(k=>columns.indexOf(k)<0 || columns.indexOf(k)!==columns.lastIndexOf(k)))
    throw Error("Choose a NinjaTrader Trades grid CSV with entry and exit details.");
  const pairs=[],issues=[],counts=new Map();
  const timestamp=value=>parseTime(value.replace(/ (\d{1,2})(:\d\d:\d\d) (AM|PM)$/i,(_,h,ms,ap)=>
    h>0 && h<=12 ? " "+(+h%12+(ap.toUpperCase()==="PM"?12:0))+ms : "invalid"));
  for(const [i,row] of rows.entries()){
    if(row.every(s=>!s.trim()))continue;
    const get=k=>row[columns.indexOf(k)]?.trim()||"";
    if(get("account")!==name)throw Error("Enter the exact NinjaTrader account shown in the report.");
    const raw=get("instrument").replace(/^(\w+) (0[1-9]|1[012])-(\d\d)$/,(_,root,month,year)=>root+"FGHJKMNQUVXZ"[+month-1]+year);
    const parsed=executionSymbol(raw),side=get("marketpos").toLowerCase(),long=side==="long";
    const start=timestamp(get("entrytime")),end=timestamp(get("exittime"));
    const entry=amount(get("entryprice")),exit=amount(get("exitprice")),qty=Number(get("qty"));
    const pnl=amount(get("profit").replace("($","("));
    const id=[parsed?.contract,start,end,side,qty,entry,exit].join(".");
    const n=(counts.get(id)||0)+1;
    const pair={kind:"pair",provider:"NinjaTrader",name,symbol:parsed?.contract,instrument:parsed?.instrument,
      side:long?"Long":"Short",buyId:"b."+id+"."+n,sellId:"s."+id+"."+n,qty,pnl,
      buy:long?entry:exit,sell:long?exit:entry,bought:long?start:end,sold:long?end:start,observed:end};
    if(row.length!==header.length || !["long","short"].includes(side) || !(end>start) ||
      (get("currency") && get("currency")!=="USD") || !validPair(pair)) {
      issues.push("Row "+(i+2)+" · Check exact contract, USD profit and distinct times.");
      continue;
    }
    counts.set(id,n);
    pair.time=new Date(end).toISOString();
    pairs.push(pair);
  }
  return {pairs,issues,duplicates:0};
}

export function reportKey(row) {
  return row.kind==="paper" ? "paper:"+JSON.stringify([row.name,row.time,row.action,row.pnl,row.n]) : "pair:"+pairKey(row);
}

export function reportFor(text,{name,source,zone}) {
  if (!/^[\w][\w .-]{0,63}$/.test(name)) throw Error("Enter a single account label.");
  if (["ProjectX","Closed","FIFO"].includes(source)) return brokerReport(text,{name,source,zone});
  if (source==="TradingView") return paperReport(text,name);
  if(source==="NinjaTrader")return ninjaReport(text,name,zone);
  return reviewPairs(text,name,zone,source);
}

// Ignore existing files on first connection. A remembered folder resumes from its checkpoint.
// Require two identical observations to avoid reading a download in progress.
export function folderSession(directory,config,queue,checkpoint) {
  const handled=new Map(checkpoint), pending=new Map(), seen=new Map();
  let stopped=false,busy=false,first=!checkpoint, total=0;
  async function poll() {
    if (busy || stopped) return;
    busy=true;
    try {
      const files=new Map();
      for await(const handle of directory.values()){
        if(stopped)return;
        if(handle.kind!=="file" || !(/\.csv$/i.test(handle.name) || (["ProjectX","Closed","FIFO"].includes(config.source) && /\.tsv$/i.test(handle.name))))continue;
        if(files.size>=250)throw Error("Choose a dedicated folder with at most 250 CSVs.");
        const file=await handle.getFile();
        files.set(handle.name,file);
      }
      for(const cache of [pending,handled])for(const key of cache.keys())if(!files.has(key))cache.delete(key);
      let waiting=0;
      for(const [name,file] of files){
        const stamp=file.lastModified+":"+file.size;
        if(first){handled.set(name,stamp);continue}
        if(handled.get(name)===stamp)continue;
        if(pending.get(name)!==stamp || !file.size){pending.set(name,stamp);waiting++;continue}
        if(file.size>4000000)throw Error("A report exceeds 4 MB.");
        const text=await file.text();
        if(stopped)return;
        let report;
        try { report=reportFor(text,config) }
        catch(error){
          if(error.code!=="INCOMPLETE_POSITION") throw error;
          waiting++;
          continue;
        }
        const [header,...rows]=["ProjectX","Closed","FIFO"].includes(config.source)?[[]]:parseCsv(text);
        for (const [i,key] of header.entries()){
          if(!["account","accountid","accountnumber","accountname"].includes(key.toLowerCase().replace(/[ _-]/g,"")))continue;
          if(rows.some(row=>row.some(field=>field.trim()) && row[i]?.trim()!==config.name))
            throw Error("Report account does not match the watched account.");
        }
        if(report.issues.length)throw Error(report.issues[0]+" Preview this report before importing.");
        const fresh=report.pairs.filter(row=>{
          const old=seen.get(reportKey(row));
          if(old && old!==JSON.stringify(row))throw Error("Conflicting fill details. Review the report.");
          return !old;
        });
        if(fresh.length) {
          const added=await queue(fresh,()=>!stopped);
          if(stopped)return;
          total+=added;
          for(const row of fresh)seen.set(reportKey(row),JSON.stringify(row));
        }
        handled.set(name,stamp);
        pending.delete(name);
      }
      first=false;
      return {total,waiting,files:[...handled]};
    }finally{busy=false}
  }
  return {poll,stop(){stopped=true}};
}

// Only infer fields supplied by the report. Never infer a local time zone
// from the instrument, broker or machine's location.
export function detectReport(text) {
  const first=text.split(/\r?\n/,1)[0];
  const delimiter=["\t",";",","].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
  const [header=[],...data]=parseCsv(text,delimiter);
  const keys=header.map(h=>h.toLowerCase().replace(/[\s_.#()/-]/g,""));
  const has=(...names)=>names.every(n=>keys.includes(n));
  let source="";
  if(has("buyfillid","sellfillid"))source="Tradovate";
  else if(has("action","realizedp&lvalue","time"))source="TradingView";
  else if(has("contractname","enteredat","exitedat","type"))source="ProjectX";
  else if(has("instrument","entryprice","exitprice","profit") && (has("marketpos")||has("marketposition")))source="NinjaTrader";
  else if(has("entryprice","exitprice")||has("openprice","closeprice"))source="Closed";
  else if(has("fillprice")||has("executionprice")||has("price","side")||has("price","action"))source="FIFO";
  const rows=data.filter(row=>row.some(c=>c.trim()));
  const index=keys.findIndex(h=>["account","accountname","accountnumber","accountid"].includes(h));
  const accounts=new Set(index<0?[]:rows.map(row=>row[index]?.trim()||""));
  if(accounts.size>1)throw Error("This report contains several accounts. Export one account at a time.");
  const name=[...accounts][0]||"";
  const times=keys.flatMap((h,i)=>/^(enteredat|exitedat|entrytime|exittime|opentime|closetime|closingtime|timestamp|filltime|executiontime|datetime|time)$/.test(h)?[i]:[]);
  const utc=["FIFO","Closed","ProjectX"].includes(source) && times.length>0 && rows.length>0 &&
    rows.every(row=>times.every(i=>/(Z|[+-]\d\d:?\d\d)$/i.test(row[i]?.trim())));
  return {source,name,utc};
}
