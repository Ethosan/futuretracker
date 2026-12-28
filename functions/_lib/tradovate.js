import { executionSymbol,POINT_VALUE } from "../../extension/symbols.js";

const stamp=ms=>{
  const iso=new Date(ms).toISOString();
  return iso.slice(5,7)+"/"+iso.slice(8,10)+"/"+iso.slice(0,4)+" "+iso.slice(11,-1);
};
const id=n=>Number.isSafeInteger(n) && n>0;
const header="account,symbol,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp";

export function connect({environment,account,token,accountId},request=fetch) {
  if(!["live","demo"].includes(environment) || !/^[\w][\w .-]{0,63}$/.test(account||"") || !token)
    throw Error("Choose demo or live, specify the exact account and supply a Tradovate API token.");
  const base="https://"+environment+".tradovateapi.com/v1/";
  async function get(path){
    const response=await request(base+path,{
      method:"GET",redirect:"error",headers:{Authorization:"Bearer "+token},
      signal:AbortSignal.timeout(15000)
    });
    if(!response.ok)throw Error("Tradovate returned HTTP "+response.status+". Check authorization or API limits.");
    return response.json();
  }
  const names=new Map();
  let owner=accountId;
  return async function snapshot(){
    const accounts=(await get("account/list")).filter(a=>a.name===account);
    if(accounts.length!==1 || !id(accounts[0].id) || (owner && owner!==accounts[0].id))
      throw Error("Account unavailable or changed. Check the exact account name.");
    owner=accounts[0].id;
    const [positions,fills,pairs]=await Promise.all(["position/list","fill/list","fillPair/list"].map(get));
    const pos=new Map(positions.filter(p=>p.accountId===owner && id(p.id)).map(p=>[p.id,p.contractId]));
    const byId=new Map(fills.filter(f=>f.active && id(f.id)).map(f=>[f.id,f]));
    const lines=new Map();
    let skipped=0;
    for(const p of pairs){
      if(!p.active || !pos.has(p.positionId))continue;
      const contract=pos.get(p.positionId);
      const buy=byId.get(p.buyFillId),sell=byId.get(p.sellFillId);
      const start=Date.parse(buy?.timestamp),end=Date.parse(sell?.timestamp);
      if(!id(contract) || buy?.action!=="Buy" || sell?.action!=="Sell" ||
        buy.contractId!==contract || sell.contractId!==contract ||
        !id(p.qty) || p.qty>buy.qty || p.qty>sell.qty ||
        !Number.isFinite(start+end) || start===end ||
        ![p.buyPrice,p.sellPrice].every(v=>Number.isFinite(v)&&v>0) ||
        p.buyPrice!==buy.price || p.sellPrice!==sell.price){
        skipped++;continue;
      }
      if(!names.has(contract)){
        const item=await get("contract/item?id="+contract);
        if(item.id!==contract)throw Error("Contract ID mismatch.");
        names.set(contract,executionSymbol(item.name));
      }
      const symbol=names.get(contract);
      if(!symbol?.contract){skipped++;continue}
      const pnl=((p.sellPrice-p.buyPrice)*p.qty*POINT_VALUE[symbol.instrument]).toFixed(2);
      const line=[account,symbol.contract,p.buyFillId,p.sellFillId,p.qty,p.buyPrice,p.sellPrice,pnl,stamp(start),stamp(end)].join(",");
      const key=p.buyFillId+"-"+p.sellFillId;
      if(lines.has(key)&&lines.get(key)!==line)throw Error("Conflicting execution IDs. Review the broker statement.");
      lines.set(key,line);
    }
    if(lines.size>5000)throw Error("More than 5,000 pairs. Import shorter reports manually.");
    return {csv:[header,...Array.from(lines.values()).sort()].join("\n")+"\n",count:lines.size,skipped};
  };
}
