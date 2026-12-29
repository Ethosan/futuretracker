import { getToken } from "../../google/auth.js";
import { storageMode } from "../../state.js";

export function privacyControls(account) {
  return `<details class="pip-privacy" hidden>
    <summary>AI privacy · <span>On device</span></summary>
    <p>DeepSeek may process your message outside Singapore, including in China. Keep names, IDs and secrets out of questions. AI can be wrong.</p>
    <label>Share with DeepSeek
      <select aria-label="AI journal access">
        <option value="question">Question only</option>
        ${account ? '<option value="account">Selected account</option>' : ""}
        <option value="journal">Whole journal</option>
      </select>
    </label>
    <p data-scope>Only your question and coaching choices.</p>
    <label><input type="checkbox" data-history> Include my last AI question for follow-ups</label>
    <label><input type="checkbox" data-consent autocomplete="off"> I agree to share this context for coaching in this chat</label>
    <p>Day trading, finance, economics and prop firms only. Up to 5 requests per minute and 30 per 24 hours, subject to shared capacity. Turning AI off stops future sharing. <a href="/privacy#pip" target="_blank" rel="noopener">Privacy and retention</a></p>
  </details>`;
}

async function remote(payload,signal) {
  const token = await getToken({interactive:false});
  if (!token) return null;
  const res = await fetch("/api/mentor", {
    method:"POST",redirect:"error",signal,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify(payload),
  });
  return res.ok ? res.json() : {status:res.status};
}

export function bindPrivacy(box, account, prefs, cloud) {
  const panel=box.querySelector(".pip-privacy"), scope=panel.querySelector("select");
  const consent=panel.querySelector("[data-consent]"), history=panel.querySelector("[data-history]");
  const ask=box.querySelector("form button"), label=panel.querySelector("summary span");
  let previousQuestion, pending;
  function reset() {
    pending?.abort();
    previousQuestion=undefined;
    consent.checked=false;
    ask.textContent="Ask";
    label.textContent="On device";
  }
  reset();
  if (cloud && storageMode()==="cloud") {
    remote({action:"status"},AbortSignal.timeout(10000)).then(result=>{
      if(result?.available) panel.hidden=false;
    }).catch(()=>{});
  }
  scope.onchange=()=>{
    reset();
    panel.querySelector("[data-scope]").textContent=scope.value==="question" ? "Only your question and coaching choices." :
      "Adds synced trade, risk and payout summaries " + (scope.value==="account" ?
        "and matching program rules for this account’s current stage." : "across accounts and stages, plus counts of reviews, plans and habits.") +
      " No account labels, notes or screenshots.";
  };
  history.onchange=reset;
  consent.onchange=()=>{
    if (!consent.checked) return reset();
    ask.textContent="Ask AI";
    label.textContent="DeepSeek · "+scope.selectedOptions[0].textContent;
  };
  return {reset, async send(question) {
    if (panel.hidden || !consent.checked || pending) return null;
    pending=new AbortController();
    const timer=setTimeout(()=>pending?.abort(),20000);
    const buttons=box.querySelectorAll("form button,[data-ask]");
    buttons.forEach(b=>b.disabled=true);
    try {
      const data=await remote({action:"ask",consent:"pip-v2",question,...prefs,scope:scope.value,
        accountId:scope.value==="account" ? account.id : undefined,
        previousQuestion:history.checked ? previousQuestion : undefined},pending.signal);
      if (!consent.checked || !box.isConnected || pending.signal.aborted) return null;
      if (data?.insight && data?.practice) {
        if (history.checked && !data.followUp) previousQuestion=question;
        return data;
      }
      if (data?.status===422) return {refusal:"I can help with day trading, finance, economics and prop firms. Try asking how inflation affects futures."};
      return {error:data?.status===429 ? "AI limit reached. Try later." : data?.status===400 ?
        "I couldn’t send that. Leave out personal details and ask about your journal." : "DeepSeek is unavailable."};
    } catch {
      return {error:consent.checked ? "DeepSeek is unavailable." : ""};
    } finally {
      clearTimeout(timer);
      pending=undefined;
      buttons.forEach(b=>b.disabled=false);
    }
  }};
}

export function renderCoaching(node, {insight,practice,summary}) {
  const section=(title,text)=>{
    const heading=document.createElement("strong");
    heading.textContent=title;
    node.append(heading,document.createTextNode(text));
  };
  node.replaceChildren();
  section("Pip · DeepSeek",insight);
  const facts=summary?.sessions==null ? ["Question only. No journal data shared."] :
    [summary.scope==="account" ? "Current stage" : "Whole journal",summary.sessions+" sessions",summary.trades+" trades"];
  for (const [key,title] of [["meanR","Average R"],["meanLossUSD","Average loss ($)"],["estimatedFloorRoomUSD","Estimated buffer ($)"],["recordedWinningDays","Winning days"],["requiredWinningDays","Days required"],["cycleNetUSD","Cycle net ($)"],["payoutsUSD","Paid out ($)"]]) {
    if (Number.isFinite(summary?.[key])) facts.push(title+" "+Number(summary[key].toFixed(2)));
  }
  if (summary?.winningDayMinimumUSD) facts.push("Winning day minimum ($) "+summary.winningDayMinimumUSD);
  if (summary?.evaluationTargetUSD) facts.push("Evaluation target ($) "+summary.evaluationTargetUSD);
  section("What I used",facts.join(" · "));
  section("Try this",practice);
}
