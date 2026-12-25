// The one filter used by Trades and Insights: dates, gambles, firms, accounts, stages, instruments.
import { app, setFilters, resetFilters } from "../store.js";
import { RANGES } from "../analytics.js";
import { STATUSES, accountName } from "../model.js";
import { openSheet, chips, chipValues, bindChips, seg, segValue, bindSeg, esc } from "../ui.js";

export function openFilterSheet() {
  const f = app.filters;
  const custom = typeof f.range === "object";
  const firms = [...new Map(app.accounts.map((a) => [a.firm || "none", a.firmName || a.firm || "No firm"])).entries()];
  const instruments = [...new Set(app.trades.map((t) => t.instrument).filter(Boolean))].sort();
  const body = document.createElement("div");
  body.innerHTML = `
    <div class="group-label">Dates</div>
    ${seg("range", [...RANGES.map((r) => ({ v: r.id, l: r.label })), { v: "custom", l: "Custom" }], custom ? "custom" : f.range)}
    <div class="form-group" data-custom ${custom ? "" : "hidden"}>
      <div class="field"><label for="ff-from">From</label><input id="ff-from" type="date" name="from" value="${esc(custom ? f.range.from || "" : "")}"></div>
      <div class="field"><label for="ff-to">To</label><input id="ff-to" type="date" name="to" value="${esc(custom ? f.range.to || "" : "")}"></div>
    </div>
    <div class="group-label">Gamble trades</div>
    ${seg("gamble", [{ v: "include", l: "Include" }, { v: "exclude", l: "Leave out" }, { v: "only", l: "Only gambles" }], f.gamble || "include")}
    <div class="group-label">Firms</div>
    ${chips("firms", firms.map(([v, l]) => ({ v, l })), f.firms || [], { multi: true })}
    <div class="group-label">Accounts</div>
    ${chips("accounts", [...app.accounts.map((a) => ({ v: a.id, l: accountName(a) })), { v: "none", l: "No account" }], f.accounts || [], { multi: true })}
    <div class="group-label">Stage when traded</div>
    ${chips("phases", [{ v: "eval", l: "Evaluation" }, { v: "funded", l: "Funded" }, { v: "live", l: "Live" }, { v: "none", l: "No account" }], f.phases || [], { multi: true })}
    <div class="group-label">Account status now</div>
    ${chips("statuses", STATUSES.map((s) => ({ v: s.id, l: s.label })), f.statuses || [], { multi: true })}
    <div class="group-label">Instruments</div>
    ${chips("instruments", instruments, f.instruments || [], { multi: true })}
    <button class="btn block" style="margin-top:24px" data-reset>Clear all filters</button>`;
  bindChips(body);
  bindSeg(body, (name, v) => {
    if (name === "range") body.querySelector("[data-custom]").hidden = v !== "custom";
  });
  const sheet = openSheet({
    title: "Filter",
    body,
    doneLabel: "Apply",
    onDone: () => {
      const r = segValue(body, "range");
      setFilters({
        range: r === "custom" ? { from: body.querySelector("[name=from]").value, to: body.querySelector("[name=to]").value } : r,
        gamble: segValue(body, "gamble"),
        firms: chipValues(body, "firms"),
        accounts: chipValues(body, "accounts"),
        phases: chipValues(body, "phases"),
        statuses: chipValues(body, "statuses"),
        instruments: chipValues(body, "instruments"),
      });
    },
  });
  body.querySelector("[data-reset]").addEventListener("click", () => {
    resetFilters();
    sheet.close();
  });
}
