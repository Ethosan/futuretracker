import { clock,amount,validPair,pairKey } from "./performance.js";
import { parseCsv } from "./csv.js";
import { executionSymbol,POINT_VALUE } from "./symbols.js";

const normalize=s=>s.toLowerCase().replace(/[\s_.#/-]/g,"");
const money=s=>amount(s.replace("($","(").replace(/^\+/,""));
const direction=value=> /^(long|buy|b|bot)$/i.test(value)?1:/^(short|sell|s|sld)$/i.test(value)?-1:0;
function instrument(raw) {
  const symbol=raw.replace(/^CON\.F\.US\.([A-Z0-9]+)\.([FGHJKMNQUVXZ]\d{1,4})$/i,"$1$2")
    .replace(/^(\w+) (0[1-9]|1[012])-(\d\d)$/,(_,root,month,year)=>root+"FGHJKMNQUVXZ"[+month-1]+year);
  const parsed=executionSymbol(symbol);
  if(!parsed?.contract)throw Error("An exact, supported futures contract is required.");
  return parsed;
}
function timestamps(zone) {
  const local=clock(zone||"UTC");
  return text=>{
    const cleaned=text.trim().replace(/^(\d{4})-(\d\d)-(\d\d)[T ]/,"$2/$3/$1 ")
      .replace(/ (\d{1,2})(:\d\d:\d\d) (AM|PM)$/i,(_,h,ms,ap)=>
        h>0 && h<=12 ? " "+(+h%12+(ap.toUpperCase()==="PM"?12:0))+ms : "invalid")
      .replace(/(\.\d{3})\d+/, "$1");
    const match=/(?:\s*)(Z|([+-])(\d\d):?(\d\d))$/i.exec(cleaned);
    if(!match)return zone?local(cleaned):NaN;
    if(+match[3]>14 || +match[4]>59 || (+match[3]===14&&+match[4]))return NaN;
    const delta=match[2]?(match[2]==="-"?-1:1)*(+match[3]*60 + +match[4]):0;
    return utc(cleaned.slice(0,match.index))-delta*60000;
  };
}
const utc=clock("UTC");
function ledger(text,name) {
  const headerLine=text.split(/\r?\n/,1)[0];
  const delimiter=["\t",";",","].sort((a,b)=>headerLine.split(b).length-headerLine.split(a).length)[0];
  const [head=[],...rows]=parseCsv(text,delimiter);
  if(rows.length>10000)throw Error("Choose a smaller report with up to 10,000 rows.");
  const headers=head.map(normalize);
  const column=(...labels)=>{
    const ids=headers.flatMap((h,i)=>labels.includes(h)?[i]:[]);
    if(ids.length>1)throw Error("Ambiguous columns for "+labels[0]+".");
    return ids[0]??-1;
  };
  const account=column("account","accountname","accountnumber","accountid");
  const currency=column("currency","currencycode");
  return {column,rows:rows.flatMap((row,i)=>{
    if(!row.some(s=>s.trim()))return [];
    const cell=n=>row[n]?.trim()||"";
    if(row.length!==headers.length)throw Error("Incomplete row "+(i+2)+".");
    if(account>=0 && cell(account)!==name)throw Error("Use one account matching the report.");
    if(currency>=0 && cell(currency).toUpperCase()!=="USD")throw Error("Choose a USD report.");
    return [cell];
  })};
}
function paired(name,provider,symbol,qty,buy,sell,pnl,fee){
  const row={kind:"pair",name,provider,...symbol,symbol:symbol.contract,qty,
    buyId:buy.id,sellId:sell.id,buy:buy.price,sell:sell.price,bought:buy.at,sold:sell.at,
    side:buy.at<sell.at?"Long":"Short",observed:Math.max(buy.at,sell.at),pnl};
  if(fee!==undefined)row.reportedFee=fee;
  if(!validPair(row))throw Error("Check prices, quantities, identifiers and distinct entry and exit times.");
  row.time=new Date(row.observed).toISOString();
  return row;
}
export function brokerReport(text,{name,source,zone}) {
  const {column,rows}=ledger(text,name);
  const time=timestamps(zone);
  const required=(...labels)=>{
    const idx=column(...labels);
    if(idx<0)throw Error("Missing column: "+labels[0]+".");
    return idx;
  };
  const sym=required("contractname","instrument","symbol","contract","ticker");
  const size=required("size","qty","quantity","contracts","filledqty","filledquantity","volume");
  const pairs=new Map();
  let duplicates=0;
  function add(pair){
    const key=pairKey(pair);
    if(pairs.has(key)){
      if(JSON.stringify(pairs.get(key))!==JSON.stringify(pair))throw Error("Conflicting trade IDs.");
      duplicates++;
    }else pairs.set(key,pair);
  }
  if(source==="ProjectX" || source==="Closed"){
    const side=required("side","direction","type","marketpos","marketposition");
    const entry=required("enteredat","entrytime","opentime","entrytimestamp");
    const exit=required("exitedat","exittime","closetime","exittimestamp");
    const open=required("entryprice","openprice","avgentryprice");
    const close=required("exitprice","closeprice","avgexitprice");
    const pnl=required("pnl","netpnl","profit","realizedpnl","p&l");
    const fees=column("fees","commission");
    const tradeId=required("id","tradeid","ticket","positionid");
    for(const cell of rows){
      const sign=direction(cell(side)),key=cell(tradeId);
      const a={at:time(cell(entry)),price:money(cell(open)),id:"e."+key};
      const b={at:time(cell(exit)),price:money(cell(close)),id:"x."+key};
      if(!sign || !key || !(b.at>a.at))throw Error("Check direction, trade ID and timestamps.");
      const fee=cell(fees)?money(cell(fees)):undefined;
      if(fee!==undefined && !Number.isFinite(fee))throw Error("Invalid fee.");
      add(paired(name,source,instrument(cell(sym)),Number(cell(size)),sign>0?a:b,sign>0?b:a,money(cell(pnl)),fee));
    }
  }else{
    const side=required("side","action","bs","buysell","direction");
    const at=required("time","timestamp","filltime","executiontime","closingtime","datetime");
    const price=required("price","fillprice","executionprice","avgfillprice");
    const fid=column("fillid","executionid","execid","tradeid");
    const status=column("status","orderstatus");
    const ids=new Map(), stream=[];
    for(const cell of rows){
      if(status>=0 && /^(cancelled|canceled|rejected|expired|working|pending)$/i.test(cell(status)))continue;
      if(status>=0 && !/^(filled|executed|complete)$/i.test(cell(status)))throw Error("Use completed executions only. Check partial orders.");
      const contract=instrument(cell(sym));
      const fill={sign:direction(cell(side)),qty:Number(cell(size)),price:money(cell(price)),at:time(cell(at)),contract};
      if(!fill.sign || !Number.isSafeInteger(fill.qty)||fill.qty<1||!(fill.price>0)||!Number.isFinite(fill.at))throw Error("Check fill direction, size, price and timestamp.");
      const id=matchId(cell(fid),fill,fid>=0);
      const key=contract.contract+":"+id;
      if(ids.has(key)){
        if(fid<0 || ids.get(key)!==JSON.stringify(fill))throw Error("Ambiguous fills. Supply distinct execution IDs.");
        duplicates++;continue;
      }
      ids.set(key,JSON.stringify(fill));
      stream.push({...fill,id});
    }
    stream.sort((a,b)=>a.at-b.at);
    const books=new Map();
    for(const fill of stream){
      const symbol=fill.contract.contract;
      if(!books.has(symbol))books.set(symbol,[]);
      const book=books.get(symbol);
      while(fill.qty && book.length && book[0].sign!==fill.sign){
        const first=book[0],qty=Math.min(first.qty,fill.qty);
        const buy=fill.sign>0?fill:first,sell=fill.sign>0?first:fill;
        const gross=Number(((sell.price-buy.price)*qty*POINT_VALUE[fill.contract.instrument]).toFixed(2));
        add(paired(name,source,fill.contract,qty,buy,sell,gross));
        first.qty-=qty;fill.qty-=qty;
        if(!first.qty)book.shift();
      }
      if(fill.qty)book.push(fill);
    }
    if([...books.values()].some(book=>book.length)){
      const error=Error("Open or incomplete position. Export a full period starting and ending flat for every contract.");
      error.code="INCOMPLETE_POSITION";
      throw error;
    }
  }
  return {pairs:[...pairs.values()],duplicates,issues:[]};
}
function matchId(value,fill,required){
  if(!required)return [fill.contract.contract,fill.at,fill.sign,fill.qty,fill.price].join(".");
  if(!/^[\w.-]{1,80}$/.test(value))throw Error("Missing or invalid execution ID.");
  return value;
}
