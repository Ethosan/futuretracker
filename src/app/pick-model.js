// The accounts for the trade picker, grouped by firm, with what the picker can narrow them by.
import { nameParts, shortSize } from "./model.js";
import { accountTag, phaseWord } from "./status.js";
import { firmKey } from "./marks.js";

const firmLabel = (a) => (a ? a.firmName || (a.firm === "personal" ? "Personal" : a.firm === "paper" ? "Paper" : "Other") : "Other");

// The pieces of one account, as the picker shows it. Two accounts with the same name in a firm also show their number.
export function pickerModel(accounts) {
  const firms = new Map();
  for (const a of accounts) {
    const k = firmKey(a);
    if (!firms.has(k)) firms.set(k, { key: k, name: firmLabel(a), accounts: [] });
    firms.get(k).accounts.push(a);
  }
  for (const f of firms.values()) {
    const count = new Map();
    for (const a of f.accounts) count.set(nameParts(a).name, (count.get(nameParts(a).name) || 0) + 1);
    f.rows = f.accounts.map((a) => {
      const name = nameParts(a).name || a.label;
      const tag = accountTag(a);
      return {
        v: a.label,
        name: count.get(name) > 1 && tag ? `${name} ${tag}` : name,
        line: [phaseWord(a), tag && count.get(name) === 1 ? tag : ""].filter(Boolean).join(" · "),
        type: a.planName || "",
        size: a.size ? shortSize(a.size) : "",
        find: [a.nickname, a.label, a.sourceLabel, a.planName, a.size ? shortSize(a.size) : "", a.size].filter(Boolean).join(" ").toLowerCase(),
        a,
      };
    });
    f.types = [...new Set(f.rows.map((r) => r.type).filter(Boolean))];
    const bySize = [...f.rows].filter((r) => r.a.size).sort((x, y) => Number(x.a.size) - Number(y.a.size));
    f.sizes = [...new Set(bySize.map((r) => r.size))];
  }
  return [...firms.values()];
}

