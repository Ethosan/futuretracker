export const stages = [
  "Evaluation",
  "Funded",
  "Live",
  "Practice",
  "Unclassified",
];
export const income = ["Payout", "Refund", "Other income"];
export const kinds = [
  ...income,
  "Evaluation fee",
  "Reset fee",
  "Activation fee",
  "Subscription",
  "Data fee",
  "Other expense",
];

export function stageAt({ account, date }, history) {
  const change = history
    .filter((h) => h.account === account && h.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (change) return change.stage;
  if (account === "Live") return "Live";
  if (account?.startsWith("Paper · ")) return "Practice";
  return "Unclassified";
}

export function forStage(rows, history, stage) {
  return stage ? rows.filter((r) => stageAt(r, history) === stage) : rows;
}

export function signedCents(row) {
  return income.includes(row.kind) ? row.cents : -row.cents;
}

export function cashFlow(rows) {
  let received = 0,
    spent = 0;
  const months = new Map();
  for (const row of rows) {
    const amount = signedCents(row);
    if (amount > 0) received += amount;
    else spent -= amount;
    const month = row.date.slice(0, 7);
    months.set(month, (months.get(month) || 0) + amount);
  }
  return {
    received,
    spent,
    net: received - spent,
    months: [...months].sort(([a], [b]) => a.localeCompare(b)),
  };
}

export function validateBook(book) {
  if (!Array.isArray(book?.payments) || !Array.isArray(book?.history))
    throw Error("Choose a journal finance backup.");
  const ids = new Set();
  for (const row of [...book.payments, ...book.history]) {
    if (
      typeof row.account !== "string" ||
      !row.account.trim() ||
      row.account === "all" ||
      row.account.length > 160 ||
      !/^\d{4}-\d\d-\d\d$/.test(row.date) ||
      !Number.isFinite(Date.parse(row.date)) ||
      new Date(row.date).toISOString().slice(0, 10) !== row.date ||
      typeof row.id !== "string" ||
      !row.id ||
      ids.has(row.id)
    )
      throw Error("Invalid or duplicate record.");
    ids.add(row.id);
  }
  for (const r of book.payments)
    if (
      !kinds.includes(r.kind) ||
      !Number.isSafeInteger(r.cents) ||
      r.cents < 1 ||
      typeof r.note !== "string"
    )
      throw Error("Invalid transaction.");
  for (const h of book.history)
    if (!stages.includes(h.stage)) throw Error("Invalid account stage.");
  return book;
}
