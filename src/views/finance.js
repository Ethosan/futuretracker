import {
  state,
  getBook,
  saveBook,
  scopedRows,
  visibleTrades,
} from "../state.js";
import {
  stages,
  kinds,
  signedCents,
  cashFlow,
  stageAt,
  validateBook,
} from "../ledger.js";
import { esc, isoDate, money, posNeg } from "../format.js";
import { $, toast } from "../ui.js";

const options = (values, selected) =>
  values
    .map(
      (v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`,
    )
    .join("");
const amount = (n) =>
  `<strong class="${n ? posNeg(n) : ""}">${money(n, { sign: n > 0 })}</strong>`;
const dateField = (label, date) =>
  `<label>${label}<input type="date" name="date" value="${date}" required></label>`;
const accountField = (account) =>
  `<label>Account<input name="account" list="account-options" maxlength="140" value="${esc(account)}" placeholder="Choose or name an account" required></label>`;
let refresh,
  editing,
  period = "";
export function setupFinance(render) {
  refresh = render;
  $("stage-filter").innerHTML =
    '<option value="">All stages</option>' + options(stages);
  $("stage-filter").onchange = (e) => {
    state.stage = e.target.value;
    render();
  };
}

export function renderComparison() {
  const groups = new Map(),
    history = getBook().history;
  for (const trade of visibleTrades()) {
    const account = trade.account || "Unassigned",
      stage = stageAt(trade, history);
    const key = JSON.stringify([account, stage]);
    if (!groups.has(key))
      groups.set(key, { account, stage, n: 0, w: 0, sum: 0 });
    const g = groups.get(key);
    g.n++;
    g.w += Number(trade.netPnl > 0);
    g.sum += trade.netPnl;
  }
  $("compare").innerHTML = groups.size
    ? `<details class="panel" open><summary>Account performance</summary>
 <div class="table-scroll"><table class="ledger"><thead><tr><th>Account</th><th>Stage</th><th>Trades</th><th>Win rate</th><th>Journal P&amp;L</th></tr></thead><tbody>
 ${[...groups.values()].map((g) => `<tr><td>${esc(g.account)}</td><td>${g.stage}</td><td>${g.n}</td><td>${((100 * g.w) / g.n).toFixed(1)}%</td><td>${amount(g.sum)}</td></tr>`).join("")}</tbody></table></div>
 <p class="hint">Manage account stages and their start dates in Finance.</p></details>`
    : "";
}

export function renderFinance() {
  const book = getBook(),
    root = $("view-finance");
  const scoped = scopedRows(book.payments);
  const rows = scoped
    .filter((r) => r.date.startsWith(period))
    .sort((a, b) => b.date.localeCompare(a.date));
  const { received, spent, net, months } = cashFlow(rows);
  const max = Math.max(1, ...months.map(([, n]) => Math.abs(n)));
  const current = book.payments.find((p) => p.id === editing);
  const account = state.account === "all" ? "" : state.account;
  const history = [...book.history].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  root.innerHTML = `<header class="page-header"><h1 class="page-title" id="finance-title">Finance</h1>
 <p class="page-sub">Cash flow · USD</p>
 <div class="header-tools"><select aria-label="Transaction month" id="ledger-period"><option value="">All months</option>${options([...new Set([...scoped.map((r) => r.date.slice(0, 7)), period].filter(Boolean))].sort().reverse(), period)}</select>
 <button class="btn btn-ghost" id="new-fee">+ Eval fee</button>
 <button class="btn btn-primary" id="new-payment">+ Payout</button></div></header>
 <form class="panel entry" id="payment" ${current ? "" : "hidden"}>
 ${accountField(current?.account ?? account)}${dateField("Payment date", current?.date || isoDate())}
 <label>Category<select name="kind">${options(kinds, current?.kind)}</select></label>
 <label>Amount (USD)<input name="amount" required type="number" min="0.01" step="0.01" max="999999999" placeholder="0.00" value="${current ? (current.cents / 100).toFixed(2) : ""}"></label>
 <label>Note<input name="note" maxlength="240" value="${esc(current?.note)}"></label>
 <div><button class="btn btn-primary">Save</button> <button type="button" class="btn-small" id="cancel-payment">Cancel</button></div></form>
 <div class="balances">${[
   ["Net cash flow", net],
   ["Income", received],
   ["Expenses", -spent],
 ]
   .map(
     ([label, n]) =>
       `<div class="panel"><span>${label}</span>${amount(n / 100)}</div>`,
   )
   .join("")}</div>
 <details class="panel" id="stages"><summary>Account stages · ${history.length} saved</summary>
 <p class="hint">Leave the date blank for all history. Later stages start on the selected date.</p>
 <form id="stage-form" class="entry">${accountField(account)}<label>Stage<select name="stage">${options(stages, state.stage)}</select></label>
 <label>Start date<input name="date" type="date"></label><button class="btn btn-primary">Save stage</button></form>
 ${history.map((h) => `<div class="stage-row"><b>${esc(h.account)}</b> ${h.stage} · ${h.date === "0001-01-01" ? "From the beginning" : h.date}<button class="btn-small" data-remove-stage="${esc(h.id)}">Remove</button></div>`).join("")}</details>
 <section class="panel"><h2>Cash flow by month</h2>${months.length ? months.map(([m, n]) => `<div class="cash-line"><span>${m}</span><div><i class="${posNeg(n)}" style="width:${(100 * Math.abs(n)) / max}%"></i></div>${amount(n / 100)}</div>`).join("") : '<p class="hint">Add a payout or fee to start your monthly history.</p>'}</section>
 <section class="panel"><h2>Transactions · ${rows.length}</h2>
 ${rows.length ? `<div class="table-scroll"><table class="ledger"><thead><tr><th>Date</th><th>Account</th><th>Category</th><th>Note</th><th>Amount</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td>${r.date}</td><td>${esc(r.account)}</td><td>${r.kind}</td><td>${esc(r.note)}</td><td>${amount(signedCents(r) / 100)}</td><td><button class="btn-small" data-edit="${esc(r.id)}">Edit</button> <button class="btn-small" data-delete="${esc(r.id)}">Delete</button></td></tr>`).join("")}</tbody></table></div>` : '<p class="hint">No payments in this view. Journal P&amp;L is tracked separately.</p>'}</section>
 <p class="hint">${state.demo ? "Demo changes last until reload." : "Transactions and stage history stay in this browser, even when trades sync to Sheets."}</p>
 <button class="btn-small" id="backup">Export all finance data</button> <button class="btn-small" id="restore">Import backup</button><input hidden type="file" id="backup-file" accept=".json">`;
  const commit = (next, open = false) => {
    try {
      if (JSON.stringify(book)!==JSON.stringify(getBook())) {
        throw Error("Finance changed in another tab. Reload before saving.");
      }
      saveBook(next);
      editing = null;
      refresh();
      if (open) $("stages").open = true;
      toast("Saved");
    } catch (e) {
      toast(e.message, true);
    }
  };
  $("ledger-period").onchange = (e) => {
    period = e.target.value;
    renderFinance();
  };
  function startPayment(kind) {
    editing = null;
    renderFinance();
    $("payment").hidden = false;
    const fields = $("payment").elements;
    fields.kind.value = kind;
    (fields.account.value ? fields.amount : fields.account).focus();
  }
  $("new-payment").onclick = () => startPayment("Payout");
  $("new-fee").onclick = () => startPayment("Evaluation fee");
  $("cancel-payment").onclick = () => {
    editing = null;
    renderFinance();
  };
  $("payment").onsubmit = (e) => {
    e.preventDefault();
    const { account, date, kind, amount, note } = Object.fromEntries(
      new FormData(e.target),
    );
    const row = {
      account: account.trim(),
      date,
      kind,
      note,
      cents: Math.round(Number(amount) * 100),
      id: current?.id || crypto.randomUUID(),
    };
    commit({
      ...book,
      payments: [...book.payments.filter((r) => r.id !== row.id), row],
    });
  };
  $("stage-form").onsubmit = (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const stage = {
      ...data,
      account: data.account.trim(),
      date: data.date || "0001-01-01",
      id: crypto.randomUUID(),
    };
    const keep = history.filter(
      (h) => h.account !== stage.account || h.date !== stage.date,
    );
    if (
      keep.length !== history.length &&
      !confirm("Replace the stage for this start date?")
    )
      return;
    commit({ ...book, history: [...keep, stage] }, true);
  };
  root.onclick = (e) => {
    const d = e.target.dataset;
    if (d.edit) {
      editing = d.edit;
      renderFinance();
      $("payment").elements.account.focus();
    }
    if (d.delete && confirm("Delete this transaction?"))
      commit({
        ...book,
        payments: book.payments.filter((r) => r.id !== d.delete),
      });
    if (d.removeStage && confirm("Remove this stage and recalculate history?"))
      commit(
        { ...book, history: history.filter((h) => h.id !== d.removeStage) },
        true,
      );
  };
  $("backup").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(book)], { type: "application/json" }),
    );
    link.download = "finance-" + isoDate() + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  $("restore").onclick = () => $("backup-file").click();
  $("backup-file").onchange = async (e) => {
    try {
      const incoming = validateBook(JSON.parse(await e.target.files[0].text()));
      if (
        confirm(
          "Replace this journal’s finance data and stage history with " +
            incoming.payments.length +
            " transactions and " +
            incoming.history.length +
            " stages?",
        )
      )
        commit(incoming);
    } catch {
      toast("Could not read finance backup.", true);
    }
  };
}
