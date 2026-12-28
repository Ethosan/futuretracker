import { getToken } from "../google/auth.js";

export async function showSandboxBilling(root) {
  const api=async action=>{
    const token=await getToken({interactive:false});
    const response=await fetch("/api/billing",{method:"POST",redirect:"error",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({action})});
    if(!response.ok)throw Error("Sandbox unavailable");
    return response.json();
  };
  let state;
  try{state=await api("status")}catch{return}
  if(!state.sandbox || !root.isConnected)return;
  root.hidden=false;
  root.innerHTML=`<div class="group-label">Floe Pro · Stripe test mode</div>
    <div class="list"><div class="item"><div class="grow">
      <div class="title">${state.pro?"Test subscription active":"Test billing"}</div>
      <div class="meta" role="status">Use Stripe test data only. No real charges or changes to your journal.</div>
    </div></div></div>`;
  const list=root.querySelector(".list");
  for(const [action,label] of state.manage?[["portal","Manage test subscription"]]:
    [["monthly","Test monthly · US$8.99"],["annual","Test annual · US$79.99"]]){
    const button=document.createElement("button");
    button.className="link";
    button.textContent=label;
    const row=document.createElement("div");
    row.className="item";
    row.append(button);
    list.append(row);
    button.onclick=async()=>{
      const buttons=[...list.querySelectorAll("button")];
      buttons.forEach(b=>b.disabled=true);
      try{
        const {url}=await api(action);
        if(new URL(url).origin!==(action==="portal"?"https://billing.stripe.com":"https://checkout.stripe.com"))throw Error();
        location.assign(url);
      }catch{
        root.querySelector(".meta").textContent="Could not open Stripe. Refresh your subscription status before retrying.";
        buttons.forEach(b=>b.disabled=false);
      }
    };
  }
}
