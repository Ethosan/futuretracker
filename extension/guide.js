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
    #ring,#tip{position:fixed;pointer-events:none}
    #ring{border:3px solid #1266de;border-radius:10px;box-shadow:0 0 0 2px white,0 0 0 7px #1266de30}
    #tip{background:#074cb5;color:white;font:600 14px/20px system-ui;padding:7px 13px;border-radius:9px;box-shadow:0 3px 12px #12294733}
    #tip::after{content:"";position:absolute;left:var(--point);margin-left:-6px;width:12px;height:12px;background:inherit;transform:rotate(45deg)}
    #tip[data-side=above]::after{bottom:-5px}#tip[data-side=below]::after{top:-5px}
    #tip[data-side=right]::after{left:-5px;top:50%;margin:-6px 0 0}
    #jump{width:100%;margin-top:8px;color:#064eb2;background:#eff6ff}
    .locate{display:block;margin-top:6px;color:#064eb2}
    .locate[aria-pressed=true]{background:#e3efff;border-color:#1266de}
    @media(pointer:coarse){button{min-width:44px;min-height:44px}}
    @media(prefers-reduced-motion:no-preference) and (hover:hover){button{transition:background-color 140ms ease-out}}
  </style><div id="ring" hidden aria-hidden="true"></div><div id="tip" hidden aria-hidden="true"></div><aside aria-label="Floe recording guide">
    <header><strong>Floe · Recording guide</strong><button id="move" aria-label="Switch sides">↔</button>
      <button id="mini" aria-label="Minimize guide">−</button><button id="close" aria-label="Close guide">×</button></header>
    <button id="jump" hidden></button>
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
  // Locate only the current guide step. No page content is stored or sent.
  function pointer(){
    const ring=$("#ring"),tip=$("#tip"),jump=$("#jump"),panel=$("aside");
    let row=null,target=null,frame=0,dirty=false,afterReview=false,caption="";
    const events=new AbortController();
    const clean=s=>s.replace(/\s+/g," ").trim().toLowerCase();
    const visible=el=>el.getClientRects().length && el.checkVisibility({visibilityProperty:true});
    const unique=items=>items.length===1?items[0]:null;
    function locate(){
      const actions=[...document.querySelectorAll('button,a,[role="button"],[role="menuitem"]')];
      const named=(name,scope)=>actions.filter(el=>(!scope||scope.contains(el)) &&
        clean(el.getAttribute("aria-label")||el.textContent)===name && !el.matches(":disabled,[aria-disabled=true]") && visible(el));
      if(row==="next")return [unique(named("next")),"Next page"];
      if(afterReview){
        const heading=unique([...document.querySelectorAll('h1,h2,h3,h4,[role="heading"],summary')]
          .filter(el=>clean(el.textContent)==="execution intelligence" && visible(el)));
        if(heading)return [heading,"Copy from here"];
        const open=unique(named("open trade"));
        if(open && open.closest('[role="dialog"],dialog,[role="menu"]'))return [open,"Open trade"];
      }
      const [time,trade]=row.label.split(" · ");
      const [symbol,dir,,qty]=trade.split(" ");
      const matches=[...document.querySelectorAll('tr,[role="row"]')].filter(el=>{
        if(!visible(el))return false;
        const words=clean(el.innerText).split(" ");
        return words.join(" ").includes(clean(time)) && words.includes(dir.toLowerCase()) &&
          words.some(word=>word.replace(/\d+$/,"")===symbol.toLowerCase() || word===symbol.toLowerCase()) &&
          words.some((word,i)=>word===qty && words[i+1]==="qty");
      });
      const match=unique(matches);
      if(!match)return [null,""];
      const detail=match.nextElementSibling;
      const open=unique(named("open trade",match)) ||
        (detail && !named("review",detail).length && unique(named("open trade",detail)));
      return open?[open,"Open trade"]:[unique(named("review",match)),"Review"];
    }
    const resize=new ResizeObserver(()=>schedule(false));
    const mutations=new MutationObserver(()=>schedule(true));
    function schedule(resolve){
      dirty ||= resolve;
      if(!frame && row)frame=requestAnimationFrame(draw);
    }
    const endSpace=(r,box)=>box.left<20?r.right<innerWidth-box.width-12:r.left>box.width+12;
    function draw(){
      frame=0;
      if(!host.isConnected)return stop();
      if(!row)return;
      if(dirty || !target?.isConnected){
        dirty=false;
        const [found,label]=locate();
        if(found!==target){
          if(target)resize.unobserve(target);
          target=found;
          if(target)resize.observe(target);
        }
        caption=label;
      }
      ring.hidden=tip.hidden=jump.hidden=true;
      if(!target || !visible(target))return;
      let r=target.getBoundingClientRect();
      if(caption==="Copy from here"){
        const range=document.createRange();
        range.selectNodeContents(target);
        r=range.getBoundingClientRect();
      }
      let top=0,bottom=innerHeight,left=0,right=innerWidth;
      for(let p=target.parentElement;p && p!==document.documentElement;p=p.parentElement){
        const style=getComputedStyle(p),b=p.getBoundingClientRect();
        if(style.overflowY!=="visible"){top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)}
        if(style.overflowX!=="visible"){left=Math.max(left,b.left);right=Math.min(right,b.right)}
      }
      const off=r.bottom<=top?"↑":r.top>=bottom?"↓":r.right<=left?"←":r.left>=right?"→":"";
      const box=panel.getBoundingClientRect();
      const covered=r.left<box.right && r.right>box.left && r.top<box.bottom && r.bottom>box.top;
      if(covered && !off && innerWidth>box.width*2+40 && (endSpace(r,box)))$("#move").click();
      if(off || (covered && (innerWidth<=box.width*2+40 || !endSpace(r,box)))){
        jump.textContent=off?off+" Show "+caption:"Minimize to see "+caption;
        jump.hidden=false;
        return;
      }
      const x=Math.max(r.left,left),y=Math.max(r.top,top),end=Math.min(r.right,right),base=Math.min(r.bottom,bottom);
      if(end<=x || base<=y)return;
      Object.assign(ring.style,{left:x-4+"px",top:y-4+"px",width:end-x+8+"px",height:base-y+8+"px"});
      ring.hidden=false;
      const above=y>60;
      tip.textContent=caption==="Review"?"Click Review":caption;
      tip.dataset.side=above?"above":"below";
      tip.hidden=false;
      if(end+tip.offsetWidth+26<innerWidth && (base<box.top || end+tip.offsetWidth+26<box.left || end>box.right)){
        tip.dataset.side="right";
        tip.style.left=end+16+"px";
        tip.style.top=Math.max(6,Math.min((base+y-tip.offsetHeight)/2,innerHeight-tip.offsetHeight-6))+"px";
        return;
      }
      const center=(x+end)/2,tipX=Math.max(8,Math.min(center-tip.offsetWidth/2,innerWidth-tip.offsetWidth-8));
      tip.style.left=tipX+"px";
      tip.style.top=(above?y-16-tip.offsetHeight:base+16)+"px";
      tip.style.setProperty("--point",Math.max(10,Math.min(center-tipX,tip.offsetWidth-10))+"px");
    }
    jump.onclick=e=>{
      if(!target)return;
      if(jump.textContent.startsWith("Minimize"))$("#mini").click();
      target.scrollIntoView({block:"center",inline:"nearest",behavior:e.detail && !matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});
      schedule(true);
    };
    const listen=(type,fn)=>window.addEventListener(type,fn,{capture:true,passive:true,signal:events.signal});
    listen("scroll",()=>schedule(false));
    listen("resize",()=>schedule(true));
    listen("click",e=>{
      if(!target?.contains(e.target))return;
      afterReview=true;
      if(caption==="Review" || caption==="Open trade")step.textContent="Open the trade, then copy Execution intelligence through the replay times.";
      if(caption==="Next page"){step.textContent="Copy the next Trades page and paste it here.";set(null)}
      schedule(true);
    });
    function set(value){
      row=value;afterReview=false;
      mutations.disconnect();resize.disconnect();
      target=null;
      ring.hidden=tip.hidden=jump.hidden=true;
      if(!row)return;
      mutations.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,
        attributeFilter:["hidden","aria-expanded","class","open","aria-label"]});
      resize.observe(panel);
      schedule(true);
    }
    function stop(){
      set(null);events.abort();cancelAnimationFrame(frame);
    }
    return {set,stop,refresh:()=>schedule(true)};
  }
  const highlight=pointer();
  $("#close").onclick=()=>{highlight.stop();host.remove()};
  $("#mini").onclick=()=>{
    $("section").hidden=!$("section").hidden;
    $("#mini").textContent=$("section").hidden?"+":"−";
    $("#mini").setAttribute("aria-label",$("section").hidden?"Expand guide":"Minimize guide");
  };
  $("#move").onclick=()=>{
    const left=host.style.left!=="12px";
    highlight.refresh();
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
    highlight.set(null);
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
      const pointTo=row=>{
        for(const button of list.querySelectorAll(".locate"))button.setAttribute("aria-pressed",String(button.record===row));
        highlight.set(row);
        step.textContent="Press Review or Open trade for "+row.label+". Copy Execution intelligence through the replay times and paste here.";
      };
      for(const row of data.rows){
        const li=document.createElement("li"),small=document.createElement("small");
        li.textContent=row.label+(row.pnl==null?"":" · "+row.pnl.toLocaleString("en-US",{style:"currency",currency:"USD"}));
        small.textContent=row.state+(row.missing.length?" · Missing "+row.missing.join(", "):"");
        li.append(small);list.append(li);
        if(data.page && row.state==="Saved" && row.missing.length){
          const button=document.createElement("button");
          button.type="button";button.textContent="Show on page";button.className="locate";button.record=row;
          button.onclick=()=>pointTo(row);li.append(button);
        }
      }
      if(data.count){
        save.hidden=false;
        save.textContent=data.page?"Save "+data.count+" new trades":data.rows[0].state==="Add details"?"Add missing details":"Save trade";
        save.onclick=e=>{if(e.isTrusted)check(data.confirm)};
        step.textContent="Check the account and rows, then press "+save.textContent+".";
      }else if(conflict)step.textContent="Check the matching trades in Floe. Ambiguous matches are left alone.";
      else if(!recorded.length)step.textContent="Copy Execution through the replay times under Selected Trade, then paste again.";
      else if(data.page && next)pointTo(next);
      else if(data.page){highlight.set("next");step.textContent="This page is recorded. Press Next in Trades and paste the next page.";}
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
