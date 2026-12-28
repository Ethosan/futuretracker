// Checks every official page Floe's prop firm rules come from (the presets' plan sources and
// the extra firm guides) against the copy recorded when the rules were last checked.
//   node scripts/check-rules.mjs           report changed, gone or bot-blocked pages; exit 1 if any changed or are gone
//   node scripts/check-rules.mjs --update  record the pages as they are now (after updating presets.js)
// A changed page means a firm may have changed its rules: read it, update src/app/presets.js and
// PRESETS_CHECKED, then run with --update. Runs weekly in GitLab CI (the rule-check job).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { RULE_GUIDES } from "../src/app/ruleSources.js";

const FILE = new URL("../data/rule-sources.json", import.meta.url);
const UA = "Mozilla/5.0 (compatible; FloeRuleCheck/1.0; +https://floejournal.com/rules)";

export function ruleUrls() {
  const urls = new Map();
  for (const firm of FIRM_PRESETS) {
    for (const plan of firm.plans) for (const u of plan.sources) urls.set(u, firm.id);
    for (const [, u] of RULE_GUIDES[firm.id] || []) urls.set(u, firm.id);
  }
  return urls;
}

// The readable text of a page, without markup, scripts or "updated 3 days ago" lines that change on their own.
export function pageText(html) {
  return html
    .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .split("\n").map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && !/^(updated|written by|posted)\b.*\b(ago|today|yesterday|this week|last week)\b/i.test(l) && !/^©/.test(l))
    .join("\n");
}

async function fetchText(url) {
  let error;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
      if (res.ok) return { text: pageText(await res.text()) };
      error = { error: "HTTP " + res.status, gone: res.status === 404 || res.status === 410 };
      if (error.gone) return error;
    } catch (e) { error = { error: e.name === "TimeoutError" ? "timed out" : e.message }; }
  }
  return error;
}

// Compares fetched pages with the saved record. Gone (404) or changed pages need a person;
// pages a firm's site won't show to automated checks are listed but don't fail the check.
export function compare(saved, results, today, update = false) {
  const changed = [], gone = [], blocked = [], added = [], next = {};
  for (const r of results) {
    const before = saved[r.url];
    if (r.error) {
      (r.gone ? gone : blocked).push(r);
      next[r.url] = before?.hash ? before : { firm: r.firm, blocked: r.error };
      continue;
    }
    const hash = createHash("sha256").update(r.text).digest("hex").slice(0, 16);
    if (!before?.hash) added.push(r);
    else if (before.hash !== hash) changed.push(r);
    next[r.url] = update || !before?.hash || before.hash === hash ? { firm: r.firm, hash, checked: today } : before;
  }
  return { changed, gone, blocked, added, next };
}

async function main() {
  const update = process.argv.includes("--update");
  const saved = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
  const urls = [...ruleUrls()];
  const results = [];
  for (let i = 0; i < urls.length; i += 6) {
    results.push(...await Promise.all(urls.slice(i, i + 6).map(async ([url, firm]) => ({ url, firm, ...await fetchText(url) }))));
  }
  const { changed, gone, blocked, added, next } = compare(saved, results, new Date().toISOString().slice(0, 10), update);
  const line = (r) => `  ${r.firm.padEnd(11)} ${r.url}${r.error ? "  (" + r.error + ")" : ""}`;
  const list = (title, rows) => rows.length && console.log(`\n${title} (${rows.length}):\n` + rows.map(line).join("\n"));
  console.log(`Checked ${results.length} official rule pages: ${results.length - blocked.length - gone.length} read.`);
  list("CHANGED since the rules were last checked", changed);
  list("GONE: the page no longer exists, so find where the firm moved it", gone);
  list("New pages, recorded now", update ? [] : added);
  list("The firm's site would not show these to an automated check, so check them by hand", blocked);
  writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.entries(next).sort()), null, 1) + "\n");
  if (!update && (changed.length || gone.length)) {
    console.log("\nRead those pages, update src/app/presets.js (or evaluations.js) and the plan's checked date, then run: node scripts/check-rules.mjs --update");
    process.exit(1);
  }
}

if (import.meta.url === new URL(process.argv[1], "file://").href || process.argv[1]?.endsWith("check-rules.mjs")) main();
