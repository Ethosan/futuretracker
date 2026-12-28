import { fundedGuide, ruleLinks, accountSources } from "../ruleSources.js";
import { stepRow } from "../side-scroll.js";
// Add or edit a prop firm account: firm and plan presets fill the rules, which stay editable.
import { FIRM_PRESETS, PRESETS_CHECKED } from "../presets.js";
import { app, saveRecords, removeRecord, saveTrades } from "../store.js";
import { rulesFor, STATUSES, FUNDED_BY, newAccount, rulesFromPreset, firmById, planById, uid, blankRules, shortSize, templateFrom } from "../model.js";
import { openSheet, esc, toast, confirmSheet, $ } from "../ui.js";
import { isoDate } from "../../format.js";
import { firmMark, markTile } from "../marks.js";

const DD_TYPES = [
  ["eod", "End of day trailing"],
  ["intraday", "Intraday trailing"],
  ["static", "Static"],
];

const switchRow = (id, name, title, note, on) =>
  `<div class="field switch-row"><label for="${id}">${title}<small>${note}</small></label><input id="${id}" name="${name}" type="checkbox" class="toggle" ${on ? "checked" : ""}></div>`;

// Tells the styles which dates are still empty, and opens the calendar when you tap one of those.
function markDates(form) {
  for (const el of form.querySelectorAll('input[type="date"]')) el.toggleAttribute("data-empty", !el.value);
}
function bindDates(form) {
  form.classList.add("boxed");
  form.addEventListener("input", () => markDates(form));
  form.addEventListener("click", (e) => {
    if (!e.target.matches('input[type="date"][data-empty]')) return;
    try {
      e.target.showPicker();
    } catch {} // Not every browser lets a page open it. Typing still works.
  });
}

const num = (v) => (v === "" || v == null || isNaN(Number(v)) ? null : Number(v));

function rulesFields(prefix, r, title, planId) {
  const f = (k, label, ph = "None", cls = "") =>
    `<div class="field ${cls}"><label for="${prefix}-${k}">${label}</label><input id="${prefix}-${k}" name="${prefix}.${k}" inputmode="decimal" placeholder="${ph}" value="${esc(r?.[k] ?? "")}"></div>`;
  return `<div class="group-label">${title}</div><div class="form-group">
    ${f("start", "Start balance", "e.g. 50000")}
    ${prefix === "eval" ? f("target", "Profit target", "None") : ""}
    ${f("dd", "Max drawdown", "None", prefix === "eval" ? "long" : "")}
    <div class="field long"><label for="${prefix}-ddType">Drawdown type</label><select id="${prefix}-ddType" name="${prefix}.ddType">${DD_TYPES.map(
      ([v, l]) => `<option value="${v}" ${r?.ddType === v ? "selected" : ""}>${l}</option>`,
    ).join("")}</select></div>
    ${f("lockFloor", "Stops trailing at")}
    ${f("dll", "Daily loss limit", "None")}
    ${f("dailyProfitCap", "Daily profit cap")}
    ${f("consistency", "Consistency %", "None")}
    ${prefix==="funded"?`<div class="field long"><label for="funded-consistencyWindow">Best day resets</label>
      <select id="funded-consistencyWindow" name="funded.consistencyWindow">
        <option value="cycle">After payout approval</option>
        <option value="phase" ${r?.consistencyWindow==="phase"?"selected":""}>Only on phase reset</option>
      </select></div>`:""}
    ${prefix==="funded" && ["tradeify-lightning","pace-instant"].includes(planId)?`<div class="field long"><label for="funded-consistencySchedule">Consistency rate</label>
      <select id="funded-consistencySchedule" name="funded.consistencySchedule">
        <option value="auto">Use plan and purchase date</option>
        <option value="fixed" ${r?.consistencySchedule==="fixed"?"selected":""}>Fixed at entered %</option>
        <option value="progressive" ${r?.consistencySchedule==="progressive"?"selected":""}>20% → 25% → 30%</option>
      </select></div>`:""}
    <div class="field long"><label for="${prefix}-maxContracts">Max size</label><input id="${prefix}-maxContracts" name="${prefix}.maxContracts" value="${esc(r?.maxContracts || "")}" placeholder="e.g. 4 minis / 40 micros"></div>
    ${prefix === "funded" ? `</div><div class="group-label">Payouts</div><div class="form-group">` : ""}
    ${f("minDays", prefix === "eval" ? "Min trading days" : "Days per payout", "None")}
    ${prefix === "funded" ? f("winningDayMin", "Winning day at least") + f("minPayout", "Min payout") + f("payoutCap", "Payout cap") + f("minBalance","Min payout balance") + f("maxPayouts","Max payouts") + f("intervalDays","Days between requests") + f("holdSeconds","Hold over (seconds)") + f("holdShare","Share held that long (%)") + `<div class="field"><label for="funded-split">Profit split</label><input id="funded-split" name="funded.split" value="${esc(r?.split || "")}" placeholder="90/10"></div>` : ""}
  </div>`;
}

export const savedPlans = () => app.plans || [];
const planLabel = (t) => [t.planName || "Plan", t.size ? shortSize(t.size) : ""].filter(Boolean).join(" ");
export function openAccountSheet(existing = null, onSaved) {
  const a = existing ? JSON.parse(JSON.stringify(existing)) : newAccount({ firm: "tradeify", firmName: "Tradeify" });
  if(existing && a.rules?.funded) a.rules.funded=rulesFor(a,"funded");
  const body = document.createElement("form");
  body.noValidate = true;
  // A new account is three short steps: the firm, then a swipe through its account types, then the few details
  // that are yours. Editing an account opens straight on the details.
  let step = existing ? 3 : 1;
  const firmOpts = [...FIRM_PRESETS.map((f) => [f.id, f.name]), ["personal", "Personal broker"], ["paper", "Backtest or sim"], ["other", "Other firm"]];
  const isPreset = (id) => !!firmById(id);
  // Under each firm: how much is filled in for you, so it reads like a catalogue, not a list of names.
  const firmSub = (id) => {
    const f = firmById(id);
    if (f) return `${f.plans.length} ${f.plans.length === 1 ? "plan" : "plans"}, rules filled in`;
    return { personal: "Your own money", paper: "Practice, kept apart from live", other: "Type the rules once" }[id] || "";
  };
  // Plans you entered yourself before, kept as templates, come first.
  const mine = (firm) => savedPlans().filter((t) => t.firm === firm);
  function planOptions(firm, plan) {
    const f = firmById(firm);
    const saved = mine(firm);
    const savedOpts = saved.length ? `<optgroup label="Your saved plans">${saved.map((t) => `<option value="saved:${esc(t.id)}" ${a.planTemplate === t.id ? "selected" : ""}>${esc(planLabel(t))}</option>`).join("")}</optgroup>` : "";
    if (!f) return `<option value="" ${a.planTemplate ? "" : "selected"}>Custom</option>` + savedOpts;
    return `<option value="">Custom</option>` + savedOpts + `<optgroup label="${esc(f.name)}">` + f.plans.map((p) => `<option value="${p.id}" ${p.id === plan && !a.planTemplate ? "selected" : ""}>${esc(p.name)}${p.type === "instant" ? " (instant)" : ""}</option>`).join("") + `</optgroup>`;
  }
  function sizeOptions(firm, plan, size) {
    const p = planById(firm, plan);
    const sizes = p ? p.sizes.map((s) => s.size) : [10000, 25000, 50000, 100000, 150000];
    if (size && !sizes.includes(Number(size))) sizes.push(Number(size));
    return sizes.sort((x, y) => x - y).map((s) => `<option value="${s}" ${Number(size) === s ? "selected" : ""}>${shortSize(s)}</option>`).join("");
  }
  const date = (k, label, cls = "") =>
    `<div class="field ${cls}"><label for="ac-${k}">${label}</label><input id="ac-${k}" name="${k}" type="date" value="${esc(a[k] || "")}"></div>`;
  const money0 = (v) => (v == null || v === "" ? "None" : "$" + Number(v).toLocaleString("en-US"));
  function summary() {
    const e = a.rules?.eval || {}, f = a.rules?.funded || {};
    const dd = { eod: "end of day", intraday: "intraday", static: "static" };
    const rows = [
      ["Size", a.size ? shortSize(a.size) : "—", "ac-size"],
      ["Profit target", money0(e.target), "eval-target"],
      ["Drawdown", e.dd ? `${money0(e.dd)}, ${dd[e.ddType] || "trailing"}` : "None", "eval-dd"],
      ["Daily loss", money0(e.dll), "eval-dll"],
      ["Consistency", e.consistency ? e.consistency + "%" : "None", "eval-consistency"],
      ["Min days", e.minDays ?? "None", "eval-minDays"],
      ["Funded drawdown", f.dd ? `${money0(f.dd)}, ${dd[f.ddType] || "trailing"}` : "None", "funded-dd"],
      ["Funded consistency", f.consistency ? f.consistency + "%" : "None", "funded-consistency"],
      ["Payout cap", money0(f.payoutCap), "funded-payoutCap"],
      ["Split", f.split || "None", "funded-split"],
    ];
    return `<div class="rules-sum">${rows.map(([k, v, id]) => `<button type="button" class="rs" data-jump="${id}"><span>${esc(k)}</span><b class="num">${esc(String(v))}</b></button>`).join("")}</div>`;
  }
  const source = () =>
    a.planTemplate ? "From the plan you saved last time." : a.plan ? "From the plan library. Check them against your firm's dashboard once." : "Type the rules once and they're saved as your plan.";
  function picker() {
    if (a.firm === "personal") return "";
    const f = firmById(a.firm);
    const saved = mine(a.firm);
    const cards = [
      ...saved.map((t) => ({ v: "saved:" + t.id, l: planLabel(t), sub: "Saved by you", on: a.planTemplate === t.id })),
      ...(f ? f.plans.map((p) => ({ v: p.id, l: p.name, sub: p.type === "instant" ? "Instant funding" : `${p.sizes.length} sizes`, on: a.plan === p.id && !a.planTemplate })) : []),
      { v: "", l: "Custom", sub: "Type the rules yourself", on: !a.plan && !a.planTemplate },
    ];
    return `<div class="group-label">Plan</div><div class="plan-cards">${cards.map((c) => `<button type="button" class="plan-card" data-plan-pick="${esc(c.v)}" aria-pressed="${c.on}"><b>${esc(c.l)}</b><span class="${c.sub === "Saved by you" ? "saved" : ""}">${esc(c.sub)}</span></button>`).join("")}</div>`;
  }
  const hiddenPickers = () => `<div hidden><select name="firm">${firmOpts.map(([v]) => `<option value="${v}" ${a.firm === v ? "selected" : ""}>${v}</option>`).join("")}</select><select name="plan">${planOptions(a.firm, a.plan)}</select><select name="size">${sizeOptions(a.firm, a.plan, a.size)}</select></div>`;
  const firmLabel = (v, l) => (v === "paper" ? "Backtest or sim" : v === "personal" ? "Personal" : v === "other" ? "Another firm" : l);
  function stepFirm() {
    return `${hiddenPickers()}<p class="wiz-q">Which firm is it with?</p>
    <div class="wiz-firms">${firmOpts.map(([v, l]) => `<button type="button" class="wiz-firm" data-firm-pick="${v}">${markTile(firmMark(v === "other" ? "n-other" : v, app.logos), 36)}<b>${esc(firmLabel(v, l))}</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`).join("")}</div>`;
  }
  // One card per account type, swiped sideways. Each card shows the rules that matter for the size you tap.
  const money1 = (v) => (v == null || v === "" ? "None" : "$" + Number(v).toLocaleString("en-US"));
  function planCard(c, size) {
    const r = c.preset ? rulesFromPreset(a.firm, c.v, size) : c.saved ? c.saved.rules : null;
    const e = r?.eval || {};
    const plan = c.preset && planById(a.firm, c.v);
    const facts = r
      ? [["Profit target", money1(e.target)], ["Drawdown", e.dd ? `${money1(e.dd)} ${{ eod: "end of day", intraday: "intraday", static: "static" }[e.ddType] || ""}` : "None"], ["Daily loss", plan && r.funded?.reviewPayout && !e.dll ? "Check plan" : money1(e.dll)], ["Price", plan && r.funded?.reviewPayout && r.price == null ? "Check firm" : money1(r.price ?? c.saved?.price)]]
      : [];
    return `<div class="wiz-card-in"><span class="wiz-kind">${esc(c.kind)}</span><h4>${esc(c.l)}</h4>
      ${c.sizes.length > 1 ? `<div class="wiz-sizes">${c.sizes.map((z) => `<button type="button" data-size-pick="${z}" aria-pressed="${z === size}">${shortSize(z)}</button>`).join("")}</div>` : ""}
      ${facts.length ? `<dl class="wiz-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${esc(v)}</dd></div>`).join("")}</dl>` : `<p class="wiz-custom">Type the rules once on the next step, and they're saved as your plan.</p>`}
      ${plan && r.funded?.reviewPayout ? `<p class="form-note">${shortSize(size)} evaluation. ${esc(plan.notes)}</p>` : ""}
      ${plan ? fundedGuide(plan, size) + ruleLinks(a.firm, plan.id, size) : ""}
      <button type="button" class="btn primary block" data-plan-go>Use this</button></div>`;
  }
  let cards = [];
  function stepPlan() {
    const f = firmById(a.firm);
    cards = [
      ...mine(a.firm).map((t) => ({ v: "saved:" + t.id, l: planLabel(t), kind: "Saved by you", sizes: [t.size].filter(Boolean), saved: t })),
      ...(f ? f.plans.map((p) => ({ v: p.id, l: p.name.replace(/\s*\(([^)]*)\)$/, " · $1"), kind: p.type === "instant" ? "Instant funding" : "Evaluation", sizes: p.sizes.map((z) => z.size), preset: true })) : []),
      { v: "", l: "Something else", kind: "Custom", sizes: [] },
    ];
    const start = (z) => (z.includes(Number(a.size)) ? Number(a.size) : z[Math.min(1, z.length - 1)]);
    return `${hiddenPickers()}<button type="button" class="wiz-back" data-wiz-back>${markTile(firmMark(a.firm, app.logos), 22)}<span>${esc(f?.name || firmLabel(a.firm, a.firmName))}</span><i>Change</i></button>
    <p class="wiz-q">Which account?</p>
    <div class="wiz-rail" data-rail>${cards.map((c, i) => `<section class="wiz-card" data-card="${i}" data-size="${c.sizes.length ? start(c.sizes) : ""}">${planCard(c, c.sizes.length ? start(c.sizes) : null)}</section>`).join("")}</div>
    <div class="wiz-nav" ${cards.length > 1 ? "" : "hidden"}><button type="button" class="wiz-step" data-rail-step="-1" aria-label="Previous account type"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><div class="wiz-dots" aria-hidden="true">${cards.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div><button type="button" class="wiz-step" data-rail-step="1" aria-label="Next account type"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div>
    ${cards.length > 1 ? `<p class="wiz-hint"><span class="by-touch">Swipe</span><span class="by-mouse">Drag or use the arrows</span> for ${cards.length > 2 ? `the other ${cards.length - 1}` : "more"}</p>` : ""}`;
  }
  function render() {
    if (step === 1) return (body.innerHTML = stepFirm());
    if (step === 2) {
      body.innerHTML = stepPlan();
      const rail = body.querySelector("[data-rail]");
      const dots = body.querySelectorAll(".wiz-dots i");
      const steps = body.querySelectorAll("[data-rail-step]");
      const mark = () => {
        const i = Math.round(rail.scrollLeft / (rail.firstElementChild.offsetWidth + 12));
        dots.forEach((d, k) => d.classList.toggle("on", k === i));
        // aria-disabled, not disabled, so the keyboard keeps its place at either end.
        steps[0].setAttribute("aria-disabled", String(i <= 0));
        steps[1].setAttribute("aria-disabled", String(i >= dots.length - 1));
      };
      rail.addEventListener("scroll", mark, { passive: true });
      for (const b of steps) b.addEventListener("click", () => stepRow(rail, Number(b.dataset.railStep)));
      mark();
      return;
    }
    body.innerHTML = `
    ${existing ? "" : `<button type="button" class="wiz-back" data-wiz-back>${markTile(firmMark(a.firm === "other" ? "n-other" : a.firm, app.logos), 22)}<span>${esc([firmById(a.firm)?.name || firmLabel(a.firm, a.firmName), a.planTemplate ? planLabel(savedPlans().find((t) => t.id === a.planTemplate) || {}) : a.plan ? (planById(a.firm, a.plan)?.name || "").replace(/\s*\(.*\)$/, "") + " " + shortSize(a.size) : ""].filter(Boolean).join(" · "))}</span><i>Change</i></button>`}
    <div ${existing ? "" : "hidden"}><div class="group-label" style="margin-top:16px">Firm</div>
    <div class="firm-grid">${firmOpts.map(([v, l]) => `<button type="button" class="firm-tile" data-firm-pick="${v}" aria-pressed="${a.firm === v}">${markTile(firmMark(v === "other" ? "n-other" : v, app.logos), 40)}<b>${esc(l.replace(" broker", "").replace("Paper / sim", "Backtest or sim"))}</b><span>${esc(firmSub(v))}</span></button>`).join("")}</div>
    ${picker()}</div>
    ${a.firm === "personal" || !existing ? "" : `<div class="group-label">Rules <span class="faint">Tap any rule to change it</span></div>${summary()}<p class="plan-note">${esc(source())}</p>`}
    <div class="form-group" style="margin-top:16px">
      <div class="field" hidden><label for="ac-firm">Firm</label><select id="ac-firm" name="firm">${firmOpts
        .map(([v, l]) => `<option value="${v}" ${a.firm === v ? "selected" : ""}>${esc(l)}</option>`)
        .join("")}</select></div>
      ${a.firm === "other" ? `<div class="field"><label for="ac-firmName">Firm name</label><input id="ac-firmName" name="firmName" value="${esc(a.firmName)}"></div>` : ""}
      ${a.firm === "personal" ? "" : `<div class="field" hidden><label for="ac-plan">Plan</label><select id="ac-plan" name="plan">${planOptions(a.firm, a.plan)}</select></div>`}
      ${(!isPreset(a.firm) || !a.plan) && a.firm !== "personal" ? `<div class="field"><label for="ac-planName">Plan name</label><input id="ac-planName" name="planName" value="${esc(a.planName)}"></div>` : ""}
      ${a.firm === "personal" ? "" : `<div class="field"><label for="ac-size">Size</label><select id="ac-size" name="size">${sizeOptions(a.firm, a.plan, a.size)}</select></div>`}
      <div class="field"><label for="ac-status">Status</label><select id="ac-status" name="status">${STATUSES.map(
        (s) => `<option value="${s.id}" ${a.status === s.id ? "selected" : ""}>${s.label}</option>`,
      ).join("")}</select></div>
    </div>
    ${accountSources(a)}
    <p class="form-note">${planById(a.firm, a.plan)?.checked ? "Check your saved limits and funded path against the firm dashboard. " + esc(planById(a.firm, a.plan).notes) : isPreset(a.firm) && a.plan ? "Rules below come from the firm's site, checked " + PRESETS_CHECKED + ". Edit anything that differs on your account." : "Pick a plan to fill in the rules, or enter them yourself."}</p>
    <div class="form-group">
      <div class="field wide"><label for="ac-label">Account number</label><input id="ac-label" name="label" placeholder="As shown on the platform" value="${esc(a.label)}"></div>
      <div class="field"><label for="ac-nick">Nickname</label><input id="ac-nick" name="nickname" placeholder="Optional" value="${esc(a.nickname)}"></div>
      <div class="field"><label for="ac-platform">Platform</label><input id="ac-platform" name="platform" placeholder="e.g. Tradovate" list="ac-platforms" value="${esc(a.platform)}"><datalist id="ac-platforms">${["Tradovate", "Rithmic", "ProjectX", "NinjaTrader", "TradingView", "Quantower", "DXtrade", "Volumetrica", "TradeSystem"].map((v) => `<option value="${v}">`).join("")}</datalist></div>
    </div>
    <p class="form-note">Trades are matched to this account by its Account ID. Use the same ID the extension and imports use.</p>
    ${existing ? "" : `<details class="fold more-details"><summary><span>More details</span></summary>`}
    <div class="group-label">Purchase</div>
    <div class="form-group three">
      <div class="field"><label for="ac-cost">Price paid</label><input id="ac-cost" name="cost" inputmode="decimal" placeholder="${esc(a.rules?.price ?? "0")}" value="${esc(a.cost ?? "")}"></div>
      <div class="field"><label for="ac-fundedBy">Paid with</label><select id="ac-fundedBy" name="fundedBy">${FUNDED_BY.map((v) => `<option ${a.fundedBy === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      ${date("purchasedAt", "Bought", "odd")}
    </div>
    <div class="group-label">Dates</div>
    <div class="form-group three">
      ${date("activatedAt", "Activated")}
      ${date("passedAt", "Passed")}
      ${date("fundedAt", "Funded")}
      ${date("liveAt", "Went live")}
      ${date("breachedAt", "Breached")}
      ${date("closedAt", "Closed")}
    </div>
    ${existing ? "" : `<div class="form-group switches">${switchRow("ac-addfee", "addFee", "Log the fee", "Adds the price as an expense.", true)}</div>`}
    ${a.firm === "personal" || a.firm === "paper" ? "" : `<div class="form-group switches">
      ${switchRow("ac-savePlan", "savePlan", "Save as my plan", "Next time, pick it and every rule is filled in.", a.planTemplate || !a.plan)}
      ${switchRow("ac-autoAdd", "autoAdd", "Set up new accounts for me", "When the extension finds an account on this plan, it gets these rules.", savedPlans().find((t) => t.id === a.planTemplate)?.autoAdd ?? true)}
    </div>`}
    ${a.firm === "personal" ? "" : `<details class="fold all-rules" data-allrules><summary><span>All rules</span></summary>${rulesFields("eval", a.rules?.eval, "Evaluation")}${rulesFields("funded", a.rules?.funded, "Funded", a.plan)}</details>`}
    <div class="form-group"><div class="field stack"><label for="ac-notes">Notes</label><textarea id="ac-notes" name="notes" rows="3">${esc(a.notes || "")}</textarea></div></div>
    ${existing ? "" : `</details>`}
    ${existing ? `<button type="button" class="btn block danger" style="margin-top:20px" data-delete>Delete account</button><p class="form-note">Deleting an account keeps its trades. They show under their Account ID.</p>` : ""}
  `;
    markDates(body);
  }
  function readForm() {
    const el = body.elements;
    const get = (n) => el[n]?.value ?? "";
    for (const k of ["firmName", "planName", "label", "nickname", "platform", "fundedBy", "notes", "purchasedAt", "activatedAt", "passedAt", "fundedAt", "liveAt", "breachedAt", "closedAt", "status"])
      if (el[k]) a[k] = get(k).trim();
    if (el.cost) a.cost = num(get("cost"));
    if (el.size) a.size = Number(get("size")) || a.size;
    for (const phase of ["eval", "funded"]) {
      const r = { ...(a.rules?.[phase] || blankRules(a.size)) };
      for (const k of ["start", "target", "dd", "lockFloor", "dll", "consistency", "minDays", "winningDayMin", "minPayout", "payoutCap", "dailyProfitCap", "minBalance", "maxPayouts", "intervalDays", "holdSeconds", "holdShare"])
        if (el[`${phase}.${k}`]) r[k] = num(get(`${phase}.${k}`));
      for (const k of ["ddType", "maxContracts", "split", "consistencyWindow", "consistencySchedule"]) if (el[`${phase}.${k}`]) r[k] = get(`${phase}.${k}`);
      a.rules = { ...(a.rules || {}), [phase]: r };
    }
  }
  bindDates(body);
  render();
  body.addEventListener("change", (e) => {
    const n = e.target.name;
    if (n && n.includes(".")) {
      readForm();
      const sum = body.querySelector(".rules-sum");
      if (sum) sum.outerHTML = summary();
    }
    if (n === "firm" || n === "plan" || n === "size") {
      readForm();
      if (n === "firm") {
        a.firm = e.target.value;
        // The placeholder name from the first import gives way once the account is identified.
        if (a.migrated && /not yet split|^Personal live$/.test(a.nickname || "") && a.firm !== "personal") a.nickname = "";
        a.firmName = firmById(a.firm)?.name || (a.firm === "personal" ? "Personal" : a.firm === "paper" ? "Paper" : "");
        a.plan = "";
        a.planName = "";
        if (a.firm === "personal") a.status = "live";
      }
      if (n === "plan" && e.target.value.startsWith("saved:")) {
        const t = savedPlans().find((x) => x.id === e.target.value.slice(6));
        if (t) {
          Object.assign(a, { plan: "", planTemplate: t.id, planName: t.planName, size: t.size || a.size, rules: JSON.parse(JSON.stringify(t.rules)) });
          if (!existing && t.price != null) a.cost = t.price;
        }
        return render();
      }
      if (n === "plan") a.planTemplate = "";
      if (n === "firm") a.planTemplate = "";
      if (n === "plan") {
        a.plan = e.target.value;
        const p = planById(a.firm, a.plan);
        a.planName = p?.name?.replace(/\s*\(.*\)$/, "") || "";
        if (p && !p.sizes.some((s) => s.size === Number(a.size))) a.size = p.sizes[Math.min(1, p.sizes.length - 1)].size;
      }
      if (n === "size") a.size = Number(e.target.value);
      if (a.plan) {
        const fresh = rulesFromPreset(a.firm, a.plan, a.size);
        a.rules = fresh;
        if (!existing) a.cost = fresh.price;
      } else if (n !== "firm" && !(n === "size" && a.planTemplate)) {
        a.rules = { ...a.rules, eval: { ...a.rules.eval, start: a.size }, funded: { ...a.rules.funded, start: a.size } };
      }
      render();
    }
    if (n === "status") {
      const today = isoDate();
      const map = { eval: "activatedAt", passed: "passedAt", funded: "fundedAt", live: "liveAt", breached: "breachedAt", closed: "closedAt" };
      const k = map[e.target.value];
      if (k && body.elements[k] && !body.elements[k].value) body.elements[k].value = today;
      markDates(body);
    }
  });
  const pick = (name, value) => {
    const sel = body.elements[name];
    if (!sel) return;
    if (![...sel.options].some((o) => o.value === value)) sel.add(new Option(value, value));
    sel.value = value;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  };
  body.addEventListener("click", async (e) => {
    const fp = e.target.closest("[data-firm-pick]")?.dataset.firmPick;
    if (fp != null) {
      pick("firm", fp);
      if (step === 1) {
        step = firmById(fp) || mine(fp).length ? 2 : 3;
        render();
        body.closest(".sheet-body")?.scrollTo?.({ top: 0 });
      }
      return;
    }
    if (e.target.closest("[data-wiz-back]")) {
      step = step === 3 && (firmById(a.firm) || mine(a.firm).length) ? 2 : 1;
      return render();
    }
    const sz = e.target.closest("[data-size-pick]");
    if (sz) {
      const card = sz.closest("[data-card]");
      card.dataset.size = sz.dataset.sizePick;
      card.innerHTML = planCard(cards[Number(card.dataset.card)], Number(sz.dataset.sizePick));
      return;
    }
    const go = e.target.closest("[data-plan-go]");
    if (go) {
      const card = go.closest("[data-card]");
      const c = cards[Number(card.dataset.card)];
      pick("plan", c.v);
      if (c.preset && card.dataset.size) pick("size", card.dataset.size);
      step = 3;
      render();
      body.closest(".sheet-body")?.scrollTo?.({ top: 0 });
      return;
    }
    const pp = e.target.closest("[data-plan-pick]");
    if (pp) return pick("plan", pp.dataset.planPick);
    const j = e.target.closest("[data-jump]")?.dataset.jump;
    if (j) {
      const d = body.querySelector("[data-allrules]");
      if (d && j !== "ac-size") d.open = true;
      const el = body.querySelector("#" + j);
      el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      setTimeout(() => el?.focus(), 200);
      return;
    }
    if (e.target.closest("[data-delete]")) {
      if (await confirmSheet("Delete this account?", "Its trades stay in your journal. Its fees and payouts are deleted.")) {
        for (const t of app.txns.filter((x) => x.accountId === a.id)) await removeRecord(t);
        await removeRecord(existing);
        sheet.close();
        toast("Account deleted");
        location.hash = "#accounts";
      }
    }
  });
  const sheet = openSheet({
    title: existing ? "Edit account" : "New account",
    body,
    onDone: async () => {
      if (step < 3) {
        toast(step === 1 ? "Pick the firm first." : "Pick the account type first.", true);
        return false;
      }
      readForm();
      for(const r of [a.rules?.eval,a.rules?.funded]){
        if(!r)continue;
        if(["intervalDays","maxPayouts","minDays"].some(k=>r[k]!=null && (!Number.isSafeInteger(r[k]) || r[k]<0 || r[k]>36500)) ||
           ["minBalance","dailyProfitCap","holdSeconds","payoutCap","minPayout"].some(k=>r[k]!=null && (!Number.isFinite(r[k]) || r[k]<0)) ||
           [r.consistency,r.holdShare].some(v=>v!=null && !(v>0 && v<=100)) || !!r.holdSeconds!==!!r.holdShare){
          toast("Check rule amounts, whole days, percentages and both holding requirements.",true);
          return false;
        }
      }
      if (!a.label) {
        const n = app.accounts.filter((x) => x.firm === a.firm).length + 1;
        a.label = [a.firmName || "Account", shortSize(a.size), String(n).padStart(2, "0")].join("-").replace(/\s+/g, "");
      }
      if (app.accounts.some((x) => x.label === a.label && x.id !== a.id)) {
        toast("Another account already uses that Account ID.", true);
        return false;
      }
      a.checked = true;
      const recs = [a];
      // A plan you entered by hand is kept, with both stages' rules and payout rules, for the next account like it.
      const tpl = body.elements.savePlan?.checked ? templateFrom(a, { force: true }) : null;
      if (tpl) tpl.autoAdd = !!body.elements.autoAdd?.checked;
      if (tpl) {
        recs.push(tpl);
        a.planTemplate = tpl.id;
      }
      if (!existing && body.elements.addFee?.checked && a.cost)
        recs.push({ id: uid("txn"), kind: "txn", accountId: a.id, date: a.purchasedAt || isoDate(), type: "Evaluation fee", amount: a.cost, pending: false, note: "" });
      if (existing && existing.label !== a.label) a.previousLabels = [...new Set([...(existing.previousLabels || []), existing.label])];
      await saveRecords(recs);
      const moved = existing && existing.label !== a.label ? app.trades.filter((x) => x.account === existing.label) : [];
      if (moved.length) await saveTrades(moved.map((x) => ({ ...x, account: a.label })));
      toast(existing ? "Account updated" + (moved.length ? ` · ${moved.length} trades moved to the new ID` : "") : "Account added");
      onSaved?.(a);
    },
  });
  return sheet;
}

export function openTxnSheet(account, existing = null, presetType = "Payout") {
  const t = existing ? { ...existing } : { id: uid("txn"), kind: "txn", accountId: account?.id || "", date: isoDate(), type: presetType, amount: null, pending: false, note: "" };
  const types = ["Payout", "Evaluation fee", "Reset fee", "Activation fee", "Subscription", "Data fee", "Refund", "Other expense", "Other income"];
  const body = document.createElement("form");
  body.innerHTML = `
    <div class="form-group" style="margin-top:16px">
      <div class="field"><label for="tx-type">Type</label><select id="tx-type" name="type">${types.map((v) => `<option ${t.type === v ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="field"><label for="tx-amount">Amount</label><input id="tx-amount" name="amount" inputmode="decimal" placeholder="USD" value="${esc(t.amount ?? "")}"></div>
      <div class="field"><label for="tx-date">Date</label><input id="tx-date" name="date" type="date" value="${esc(t.date)}"></div>
      <div class="field"><label for="tx-acc">Account</label><select id="tx-acc" name="accountId"><option value="">No account</option>${app.accounts
        .map((x) => `<option value="${x.id}" ${x.id === t.accountId ? "selected" : ""}>${esc(x.nickname || x.label)}</option>`)
        .join("")}</select></div>
            <div class="field wide"><label for="tx-note">Note</label><input id="tx-note" name="note" value="${esc(t.note || "")}" placeholder="Optional"></div>
    </div>
    <div class="form-group switches" data-pending-row>${switchRow("tx-pending", "pending", "Requested", "Not received yet.", t.pending)}</div>
    <p class="form-note">For payouts enter the gross debit. Mark a request pending until approval, then clear Requested and use the approval date. That day ends the payout cycle.</p>
    ${existing ? `<button type="button" class="btn block danger" style="margin-top:20px" data-delete>Delete</button>` : ""}`;
  const showPending = () => ($("[data-pending-row]", body).hidden = body.elements.type.value !== "Payout");
  showPending();
  bindDates(body);
  markDates(body);
  body.addEventListener("change", showPending);
  body.addEventListener("click", async (e) => {
    if (e.target.closest("[data-delete]") && (await confirmSheet("Delete this entry?", "It is removed from your totals."))) {
      await removeRecord(existing);
      sheet.close();
    }
  });
  const sheet = openSheet({
    title: existing?.requestedAt && !existing.pending && app.txns.some(x=>x.id===existing.id && x.pending) ? "Record approval" : existing ? "Edit entry" : presetType === "Payout" ? "Add payout" : "Add fee",
    body,
    onDone: async () => {
      const el = body.elements;
      const amount = num(el.amount.value);
      if (!amount || amount <= 0) {
        toast("Enter an amount above zero.", true);
        return false;
      }
      const original=app.txns.find(x=>x.id===t.id);
      const requestedAt=el.type.value==="Payout" && !el.pending.checked ? (original?.pending?original.date:t.requestedAt) : undefined;
      if(requestedAt && (el.date.value || isoDate())<requestedAt){
        toast("Approval cannot be earlier than the request.",true);
        return false;
      }
      await saveRecords({ ...t, requestedAt, type: el.type.value, amount, date: el.date.value || isoDate(), accountId: el.accountId.value, pending: el.type.value === "Payout" && el.pending.checked, note: el.note.value.trim() });
      toast("Saved");
    },
  });
}
