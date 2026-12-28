import { app } from "../store.js";
import { accountName } from "../model.js";
import { accountTag } from "../status.js";
import { tradingToday } from "../market.js";
import { bindSeg, esc, openSheet, seg, segValue } from "../ui.js";
import { periods, resultFacts } from "../results.js";
import { openResultsCard } from "./share.js";

export function shareResults({ account, end, backtest = false } = {}) {
  const trades = app.allTrades;
  const names = new Map(app.accounts.map(a => [a.label, a.nickname || a.firmName ? [accountName(a), accountTag(a)].filter(Boolean).join(" ") : a.label]));
  for (const t of trades) {
    const label = t.account || "Live";
    if (!names.has(label)) names.set(label, label);
  }
  const labels = [...names.keys()];
  const latest = (label, test) => trades.reduce((date, t) =>
    !!t._bt === test && (!label || (t.account || "Live") === label) && Number.isFinite(t.netPnl) && t.date > date ? t.date : date, "");
  const last = latest(account, backtest);
  const sheet = openSheet({
    title: "Share results", doneLabel: "Preview",
    body: `<div class="results-picker">
      <div class="form-group">
        <label class="field">Account<select data-scope>
          <option value="">All accounts</option>
          ${labels.map((label, i) => `<option value="${i}" ${label === account ? "selected" : ""}>${esc(names.get(label))}</option>`).join("")}
        </select></label>
        <label class="field">End date<input type="date" value="${esc(end || last || tradingToday())}" required></label>
      </div>
      <div class="group-label">Period</div>
      ${seg("period", periods, "day")}
      ${app.backtests.length || backtest ? `<div class="group-label">Trades</div>
        ${seg("book", [{v:"live",l:"Live"}, {v:"bt",l:"Backtest"}], backtest ? "bt" : "live")}` : ""}
      <div class="card" data-summary role="status"></div>
      <p class="form-note">Net includes P&amp;L-only entries. Each account copy counts separately. Account names and IDs stay private.</p>
    </div>`,
    onDone() {
      const facts = read();
      if (facts) openResultsCard(facts, app.demo);
      return false;
    },
  });
  const scope = sheet.querySelector("[data-scope]");
  const date = sheet.querySelector("input");
  const label = () => scope.value === "" ? null : labels[Number(scope.value)];
  const isTest = () => segValue(sheet, "book") === "bt";
  function read() {
    return resultFacts(trades, {
      account: label(), period: segValue(sheet, "period"), end: date.value,
      backtest: isTest(), demo: app.demo,
    });
  }
  function update() {
    const facts = read();
    const summary = sheet.querySelector("[data-summary]");
    sheet.querySelector("[data-x=done]").disabled = !facts;
    if (!facts) {
      const day = latest(label(), isTest());
      summary.textContent = "No closed trades for this selection.";
      if (day) {
        const jump = document.createElement("button");
        jump.className = "link";
        jump.textContent = "Use " + day;
        jump.onclick = () => { date.value = day; update(); };
        summary.append(" ", jump);
      }
      return;
    }
    summary.innerHTML = `<div class="result-dates">${esc(facts.caption)}</div>
      <strong class="num">${app.hideMoney ? "Hidden" : esc(facts.pnl)}</strong>
      <div class="result-stats">${facts.metrics.map(([key, value]) => `<span>${esc(key)}<b>${esc(value)}</b></span>`).join("")}</div>`;
  }
  bindSeg(sheet, update);
  scope.onchange = date.oninput = update;
  update();
}
