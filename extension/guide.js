// Isolated-world UI. Only deliberate user pastes go to the receiving Floe tab.
(()=>{
  if(!/^https:\/\/(?:[\w-]+\.)*tradesystem\.io\//i.test(location.href))return;
  if(globalThis.floeGuide?.isConnected){globalThis.floeGuide.hidden=false;return}
  const host=document.createElement("div");
  globalThis.floeGuide=host;
  const root=host.attachShadow({mode:"closed"});
  root.innerHTML=`<style>
    :host{all:initial;position:fixed;right:12px;bottom:12px;z-index:2147483646;color-scheme:light}
    *{box-sizing:border-box} [hidden]{display:none!important}
    aside{font:14px/1.45 system-ui,sans-serif;color:#162b40;background:#fff;border:1px solid #cad8e4;
      width:min(354px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;
      border-radius:18px;padding:14px;box-shadow:0 8px 36px #102c4929}
    header,footer{display:flex;align-items:center;gap:6px}strong{flex:1;font-size:16px}
    p{margin:10px 0}button,select,textarea{font:inherit;color:inherit;border:1px solid #ccd8e1;border-radius:9px;background:white;padding:8px}
    button{cursor:pointer;font-weight:600}button:hover{background:#eaf4ff}button:disabled{opacity:.6}
    select,textarea{display:block;width:100%;margin:6px 0 10px}textarea{resize:vertical;font-size:13px}
    #save{background:#0763cb;color:white;width:100%;margin:8px 0}#progress{color:#166344;font-weight:600}
    ol{padding:0;list-style:none;margin:6px 0;max-height:31vh;overflow:auto}
    li{padding:9px 0;border-top:1px solid #dce5eb;font-weight:600;font-size:13px}
    small{display:block;color:#50637a;font-size:12px;font-weight:400;margin-top:3px}
    #step{background:#eff6ff;padding:10px;border-radius:9px}footer button{flex:1;font-size:13px}
  </style><aside aria-label="Floe recording guide">
    <header><strong>Floe · Recording guide</strong><button id="move" aria-label="Switch sides">↔</button>
      <button id="mini" aria-label="Minimize guide">−</button><button id="close" aria-label="Close guide">×</button></header>
    <section>
      <p id="step" role="status">Connecting to Floe…</p>
      <label>Floe account<select id="account"></select></label>
      <label>Trades page or Execution<textarea id="paste" rows="2" placeholder="Click here and paste your copy"></textarea></label>
      <footer><button id="check">Check again</button><button id="back" hidden>Back to page</button></footer>
      <p id="progress"></p><button id="save" hidden></button><ol></ol>
      <small>Only pasted text goes to your open Floe journal. Closing clears this checklist.</small>
    </section>
  </aside>`;
  document.documentElement.append(host);
  const $=selector=>root.querySelector(selector);
  const account=$("#account"),input=$("#paste"),step=$("#step"),save=$("#save"),list=$("ol"),progress=$("#progress");
  let page="",current="",busy=false;
  $("#close").onclick=()=>host.remove();
  $("#mini").onclick=()=>{
    $("section").hidden=!$("section").hidden;
    $("#mini").textContent=$("section").hidden?"+":"−";
    $("#mini").setAttribute("aria-label",$("section").hidden?"Expand guide":"Minimize guide");
  };
  $("#move").onclick=()=>{
    const left=host.style.left!=="12px";
    host.style.left=left?"12px":"auto";host.style.right=left?"auto":"12px";
  };
  // Keep paste and typing inside the panel, away from page shortcuts.
  for(const type of ["keydown","keyup","paste","input"])root.addEventListener(type,e=>e.stopPropagation());
  const ask=async data=>{
    const result=await chrome.runtime.sendMessage({floeGuide:data});
    if(!result)throw Error("Refresh Floe and TradeSystem, then reopen the guide.");
    if(result.error)throw Error(result.error);
    return result;
  };
  const instructions="In Calendar → Trades, copy one page. Paste it here to check the rows. You can also paste one Execution.";
  async function check(confirm){
    if(busy)return;
    busy=true;
    const controls=[account,input,save,$("#back"),$("#check")];
    controls.forEach(el=>el.disabled=true);
    step.textContent=confirm?"Saving to Floe…":"Checking Floe…";
    progress.textContent="";
    save.hidden=true;
    list.replaceChildren();
    try{
      if(!account.options.length){
        const {accounts}=await ask({});
        if(!accounts.length)throw Error("Add an account in Floe, then press Check again.");
        if(accounts.length>1)account.add(new Option("Choose an account",""));
        for(const a of accounts)account.add(new Option(a,a));
      }
      if(!account.value){step.textContent="Choose the destination account in Floe.";return}
      if(!current){step.textContent=instructions;return}
      let receipt;
      if(confirm)receipt=await ask({account:account.value,confirm});
      const data=await ask({account:account.value,text:current});
      if(data.page)page=current;
      $("#back").hidden=!page || current===page;
      const recorded=data.rows.filter(r=>["Saved","Add details"].includes(r.state));
      const next=recorded.find(r=>r.missing.length);
      const conflict=data.rows.find(r=>r.state==="Check match");
      progress.textContent=[data.source,data.range,recorded.length+" of "+data.rows.length+" recorded",
        recorded.filter(r=>!r.missing.length).length+" with fills, times and MFE/MAE"].filter(Boolean).join(" · ");
      for(const row of data.rows){
        const li=document.createElement("li"),small=document.createElement("small");
        li.textContent=row.label+(row.pnl==null?"":" · "+row.pnl.toLocaleString("en-US",{style:"currency",currency:"USD"}));
        small.textContent=row.state+(row.missing.length?" · Missing "+row.missing.join(", "):"");
        li.append(small);list.append(li);
      }
      if(data.count){
        save.hidden=false;
        save.textContent=data.page?"Save "+data.count+" new trades":data.rows[0].state==="Add details"?"Add missing details":"Save trade";
        save.onclick=e=>{if(e.isTrusted)check(data.confirm)};
        step.textContent="Check the account and rows, then press "+save.textContent+".";
      }else if(conflict)step.textContent="Check the matching trades in Floe. Ambiguous matches are left alone.";
      else if(!recorded.length)step.textContent="Copy Execution through the replay times under Selected Trade, then paste again.";
      else if(data.page && next)step.textContent="Press Review or Open trade for "+next.label+". Copy Execution intelligence through the replay times and paste here.";
      else if(data.page)step.textContent="This page is recorded. Press Next in Trades and paste the next page.";
      else step.textContent=page?"Return to Trades and press Back to page here to see the next missing trade.":"Return to Trades and paste the next trade or page.";
      if(receipt?.queued)step.textContent="Waiting for journal sync. "+step.textContent;
    }catch(e){step.textContent=e.message||"Reconnect to Floe and check again."}
    finally{controls.forEach(el=>el.disabled=false);busy=false}
  }
  input.oninput=()=>{current=input.value;input.value="";check()};
  account.onchange=()=>{page="";$("#back").hidden=true;check()};
  $("#back").onclick=()=>{current=page;check()};
  $("#check").onclick=()=>check();
  check();
})();
