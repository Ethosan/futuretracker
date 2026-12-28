import { reviewPairs, pairKey } from "./performance.js";

const el = id => document.getElementById(id);
const form = el("settings"), table = document.querySelector("tbody");
const money = new Intl.NumberFormat("en-US", { style:"currency", currency:"USD" });
const dialog = el("chooser");
const search = el("filter");
const options = el("options");
const zones = [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, "America/Chicago", "America/New_York", "UTC", ...Intl.supportedValuesOf("timeZone")])];
function picker(id, title, items) {
  const field = el(id);
  const trigger = el(id + "-pick");
  trigger.onclick = () => {
    el("choice-title").textContent = title;
    search.hidden = items.length < 10;
    search.value = "";
    const render = () => {
      options.replaceChildren();
      for (const [key, label] of items) {
        if (!label.toLowerCase().includes(search.value.trim().toLowerCase().replaceAll("_"," "))) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = label;
        button.setAttribute("aria-pressed", String(field.value === key));
        button.onclick = () => {
          field.value = key;
          trigger.firstElementChild.textContent = label;
          reset();
          dialog.close();
        };
        options.append(button);
      }
      if (!options.childElementCount) options.textContent = "No matches. Try a city or region.";
    };
    search.oninput = render;
    render();
    dialog.showModal();
    if (search.hidden) options.querySelector('[aria-pressed=true]')?.focus();
    else search.focus();
  };
}
picker("source","Report type",[["Tradovate","Tradovate"],["CSV","Other paired CSV"]]);
picker("zone","Report time zone",zones.map(zone => [zone,zone.replaceAll("_"," ")]));
el("cancel").onclick = () => dialog.close();
dialog.onkeydown = event => {
  const list = [...options.children];
  if (!list.length) return;
  if (event.target === search && event.key === "Enter") {
    event.preventDefault();
    list[0].click();
    return;
  }
  if (!["ArrowDown","ArrowUp"].includes(event.key)) return;
  event.preventDefault();
  const index = list.indexOf(document.activeElement);
  list[index < 0 ? 0 : (index + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length].focus();
};

let pairs = [], boxes = [], revision = 0;
function reset() {
  revision++;
  pairs = [];
  boxes = [];
  table.replaceChildren();
  el("result").hidden = true;
  for (const id of ["status","issues","error"]) el(id).textContent = "";
}
form.oninput = reset;

function totals() {
  const chosen = pairs.filter((_,i) => boxes[i].checked);
  el("all").checked = chosen.length === pairs.length;
  el("all").indeterminate = chosen.length > 0 && chosen.length < pairs.length;
  el("send").disabled = !chosen.length;
  el("send").textContent = "Queue " + chosen.length + (chosen.length === 1 ? " pair" : " pairs");
  el("amount").textContent = "Selected P&L   " + money.format(chosen.reduce((sum,r) => sum + r.pnl, 0));
}
el("all").onchange = () => {
  for (const box of boxes) box.checked = el("all").checked;
  totals();
};
table.onchange = totals;

form.onsubmit = async event => {
  event.preventDefault();
  reset();
  const request = revision;
  try {
    if (!el("zone").value) {
      el("zone-pick").focus();
      throw Error("Choose the time zone printed on the report.");
    }
    const file = el("file").files[0];
    if (file.size > 4000000) throw Error("Choose a CSV under 4 MB.");
    const text = await file.text();
    if (request !== revision) return;
    const zone = el("zone").value;
    el("error").textContent = "";
    const report = reviewPairs(text, el("account").value.trim(), zone, el("source").value);
    pairs = report.pairs;
    el("status").textContent = pairs.length + " ready · " + report.duplicates + " duplicates in file · " + report.issues.length + " skipped";
    el("issues").textContent = report.issues.join("\n");
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone:zone, dateStyle:"short",timeStyle:"medium",hourCycle:"h23" });
    for (const r of pairs) {
      const tr = table.insertRow();
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = true;
      box.setAttribute("aria-label","Include " + r.symbol + " " + fmt.format(r.observed));
      boxes.push(box);
      tr.insertCell().append(box);
      const cell = (value, detail) => {
        const td = tr.insertCell();
        td.textContent = value;
        if (detail) td.append(Object.assign(document.createElement("small"),{textContent:detail}));
        return td;
      };
      cell(r.instrument, r.symbol);
      cell(r.side + " × " + r.qty);
      const long = r.bought < r.sold;
      cell(long ? r.buy : r.sell,fmt.format(Math.min(r.bought,r.sold)));
      cell(long ? r.sell : r.buy,fmt.format(r.observed));
      cell(money.format(r.pnl)).className = r.pnl < 0 ? "loss" : "gain";
    }
    totals();
    el("result").hidden = !pairs.length;
  } catch (err) {
    el("error").textContent = err.message;
  }
};

el("send").onclick = async () => {
  const chosen = pairs.filter((_,i) => boxes[i].checked);
  if (!chosen.length) return;
  const controls = [...form.elements, ...boxes, el("all"), el("send")];
  controls.forEach(c => c.disabled = true);
  try {
    const entries = Object.fromEntries(chosen.map(r => ["pair:" + pairKey(r),r]));
    const pending = await chrome.storage.local.get(Object.keys(entries));
    for (const k of Object.keys(pending)) {
      const r = entries[k], old = pending[k];
      if (["symbol","qty","buy","sell","bought","sold","pnl"].some(f => r[f] !== old[f]))
        throw Error("A pending pair has different details. Check the queue and report time zone.");
      delete entries[k];
    }
    await chrome.storage.local.set(entries);
    reset();
    el("status").textContent = Object.keys(entries).length + " queued · " + Object.keys(pending).length + " already pending. Open the journal to check delivery.";
  } catch (err) {
    el("error").textContent = "Could not queue fills. " + err.message;
  } finally {
    controls.forEach(c => c.disabled = false);
  }
};
