// Builds the public prop firm rule pages (/rules and /rules/<firm>) from the same presets the app
// uses, so a rule fixed in src/app/presets.js or evaluations.js fixes the page too. Prices are left
// out on purpose: they change with every discount, and the pages only state what the firms' own
// rule pages say. Used by the rule-pages plugin in vite.config.js.
import { FIRM_PRESETS, PRESETS_CHECKED } from "../src/app/presets.js";
import { fundedPoints, ruleSources } from "../src/app/ruleSources.js";

export const SITE = "https://floejournal.com";

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (n) => "$" + Number(n).toLocaleString("en-US");
const size = (n) => (n >= 1000 ? n / 1000 + "K" : money(n));
const date = (iso) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// The date a plan's rules were last read on the firm's own site, and the oldest of a firm's plans.
export const planChecked = (plan) => plan.checked || PRESETS_CHECKED;
export const firmChecked = (firm) => firm.plans.map(planChecked).sort()[0];

const DD = {
  eod: ["end of day", "It trails your highest end-of-day balance. Only the balance you close the day with can move it up."],
  intraday: ["intraday", "It trails your highest balance at any moment, open profits included, so it can move up during a trade."],
  static: ["fixed", "It never moves: the limit stays the same distance below your starting balance."],
};
const ddWord = (t) => DD[t || "eod"]?.[0] || t;

function keep(split) {
  const m = /^(\d+)\/(\d+)$/.exec(split || "");
  return m ? m[1] + "%" : split || "";
}

function phase(firm, plan) {
  const m = / - Phase (\d)$/.exec(plan.name);
  if (!m) return null;
  return { n: Number(m[1]), of: firm.plans.filter((p) => / - Phase \d$/.test(p.name)).length };
}

function planIntro(firm, plan) {
  const ph = phase(firm, plan);
  if (plan.type === "instant") return "No test. You trade a funded account from the first day, under the funded rules below.";
  if (ph && ph.n < ph.of) return `Step ${ph.n} of ${ph.of}. Reach the profit target without hitting the max loss, then pass step ${ph.n + 1} to get a funded account.`;
  if (ph) return `The last step of ${ph.of}. Pass it the same way to get a funded account.`;
  return "Reach the profit target without hitting the max loss to pass. Then you trade a funded account under the funded rules below.";
}

// Columns appear only when at least one size of the plan has a value for them.
function table(caption, rows, cols) {
  const used = cols.filter(([, get]) => rows.some((r) => get(r) !== ""));
  return `<div class="rt-wrap"><table class="rt"><caption>${esc(caption)}</caption>
    <thead><tr>${used.map(([h]) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${used.map(([, get], i) => (i ? `<td>${esc(get(r))}</td>` : `<th scope="row">${esc(get(r))}</th>`)).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

const blank = (v, f = (x) => x) => (v === undefined || v === null || v === "" ? "" : f(v));

function evalTable(plan) {
  return table("The test", plan.sizes, [
    ["Account", (s) => size(s.size)],
    ["Profit target", (s) => blank(s.target, money)],
    ["Max loss", (s) => blank(s.dd, (d) => `${money(d)} (${ddWord(s.ddType)})`)],
    ["Daily loss limit", (s) => (s.dll ? money(s.dll) : plan.sizes.some((x) => x.dll) ? "None" : "")],
    ["Best day cap", (s) => blank(s.consistency, (c) => c + "% of profit")],
    ["Min. trading days", (s) => blank(s.minDays)],
    ["Max position", (s) => blank(s.maxContracts)],
  ]);
}

function fundedTable(plan) {
  const rows = plan.sizes.filter((s) => s.funded);
  if (!rows.length) return "";
  return table("Once you're funded", rows, [
    ["Account", (s) => size(s.size)],
    ["Max loss", (s) => blank(s.funded.dd ?? s.dd, (d) => `${money(d)} (${ddWord(s.funded.ddType || s.ddType)})`)],
    ["Daily loss limit", (s) => blank(s.funded.dll, money)],
    ["You keep", (s) => keep(s.funded.split)],
    ["Best day cap", (s) => blank(s.funded.consistency, (c) => c + "% of profit")],
    ["Min. payout", (s) => blank(s.funded.minPayout, money)],
    ["Max per payout", (s) => blank(s.funded.payoutCap, money)],
  ]);
}

function lockList(plan) {
  const rows = plan.sizes.map((s) => [s.size, s.lock || (s.lockFloor ? `Stops trailing at ${money(s.lockFloor)}${s.lockFloor === s.size ? ", your starting balance" : ""}.` : "")]).filter(([, t]) => t);
  if (!rows.length) return "";
  return `<details class="rt-more"><summary>When the max loss stops moving</summary><ul>${rows.map(([n, t]) => `<li><b>${size(n)}:</b> ${esc(t)}</li>`).join("")}</ul></details>`;
}

function ddNotes(plan) {
  const types = [...new Set(plan.sizes.flatMap((s) => [s.ddType || "eod", s.funded?.ddType].filter(Boolean)))];
  return `<ul class="rt-notes">${types.map((t) => `<li><b>Max loss, ${esc(ddWord(t))}:</b> ${esc(DD[t]?.[1] || "")}</li>`).join("")}</ul>`;
}

function fundedDetail(firm, plan) {
  const rows = plan.sizes.filter((s) => s.funded?.rules);
  if (!rows.length) return "";
  const same = rows.every((s) => s.funded.rules === rows[0].funded.rules);
  const list = (s) => fundedPoints(s.funded.rules).map(([label, items]) => `<p><b>${label}</b></p><ul>${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`).join("");
  const body = same ? list(rows[0]) : rows.map((s) => `<h3>${size(s.size)}</h3>${list(s)}`).join("");
  const review = rows.some((s) => s.funded.reviewPayout) ? `<p class="rt-check">${esc(firm.name)} approves every payout itself. Check that you qualify with ${esc(firm.name)} before you ask.</p>` : "";
  return `<details class="rt-more"><summary>Funded account fine print</summary>${body}${review}</details>`;
}

function planSection(firm, plan) {
  const links = ruleSources(firm.id, plan.id);
  const kind = plan.type === "instant" ? "Instant funding" : "Evaluation";
  return `<section class="rt-plan" id="${esc(plan.id)}">
    <h2>${esc(plan.name)} <span class="rt-kind">${kind}</span></h2>
    <p>${esc(planIntro(firm, plan))}</p>
    ${plan.type === "instant" ? "" : evalTable(plan)}
    ${fundedTable(plan)}
    ${ddNotes(plan)}
    ${lockList(plan)}
    ${fundedDetail(firm, plan)}
    ${plan.notes ? `<details class="rt-more"><summary>More from the rules</summary><p>${esc(plan.notes)}</p></details>` : ""}
    <p class="rt-src"><b>Official sources:</b> ${links.map(([label, url]) => `<a href="${esc(url)}" rel="noopener nofollow" target="_blank">${esc(firm.name)}: ${esc(label)}</a>`).join(" · ")}</p>
    <p class="rt-date">Checked against ${esc(firm.name)}'s own pages on ${date(planChecked(plan))}.</p>
  </section>`;
}

export const TERMS = [
  ["Profit target", "How much profit you need to make to pass the test."],
  ["Max loss (drawdown)", "How far your balance can fall before the account fails. Think of it as a floor under your balance: touch it and the account is closed."],
  ["End-of-day max loss", "The floor moves up only when you close the day at a new high balance. Profit you give back during the day doesn't move it."],
  ["Intraday max loss", "The floor follows your highest balance at any moment, open profits included. It's stricter, because a winning trade you let turn around still raises the floor."],
  ["Fixed max loss", "The floor never moves. It stays the same distance below your starting balance."],
  ["When it stops moving", "Most trailing floors stop rising at some point, often once they reach your starting balance. After that the floor stays where it is."],
  ["Daily loss limit", "The most you can lose in one day. At most firms hitting it ends your trading for the day; at some it fails the account. Each plan's fine print says which."],
  ["Best day cap (consistency)", "Limits how much of your profit can come from one day. With a 40% cap and $1,000 profit, no single day can be more than $400 of it."],
  ["You keep (profit split)", "Your share of each payout. 90% means you keep $900 of a $1,000 payout."],
  ["Minimum trading days", "How many days you must trade before you can pass or ask for a payout."],
];

const ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5.5 15.5 10 11 14.5"/></svg>';

function shell({ path, title, description, eyebrow, h1, lede, body, ld }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Floe">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/landing/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#eef3f9">
<meta name="color-scheme" content="light">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/pages/pages.css">
<link rel="stylesheet" href="/pages/rules.css">
<style>
  .scene { --scene: image-set(url(/landing/noon-1920.webp) 1x, url(/landing/noon-3840.webp) 2x); }
html, body { scrollbar-width: none; } html::-webkit-scrollbar, body::-webkit-scrollbar { display: none; }
</style>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>
</head>
<body>
<div class="scene" aria-hidden="true"><canvas data-snow></canvas></div>
<header class="top">
  <div class="top-in">
    <a class="brand" href="/" aria-label="Floe home"><img src="/icon.svg" alt="Floe logo" width="30" height="30"><span>Floe</span></a>
    <nav class="pill" aria-label="Pages"><a href="/">About</a><a href="/rules/"${path === "/rules/" ? ' aria-current="page"' : ""}>Firm rules</a><a href="/support">Support</a></nav>
    <a class="btn btn-solid btn-sm" href="/app">Open the app ${ICON}</a>
  </div>
</header>
<main id="main">
  <section class="head">
    <div class="head-copy reveal">
      <p class="eyebrow"><i></i>${eyebrow}</p>
      <h1>${esc(h1)}</h1>
      <p class="lede">${lede}</p>
    </div>
  </section>
  <div class="page">
    <article class="panel prose reveal d1">
${body}
    </article>
  </div>
</main>
<footer class="foot">
  <div class="foot-in">
    <div class="foot-brand">
      <a class="brand" href="/" aria-label="Floe home"><img src="/icon.svg" alt="Floe logo" width="28" height="28"><span>Floe</span></a>
      <p>The trading journal for futures prop firm accounts.</p>
    </div>
    <nav class="foot-cols" aria-label="More">
      <div><h3>Floe</h3><a href="/">About</a><a href="/rules/">Firm rules</a><a href="/app">Open the app</a></div>
      <div><h3>Help</h3><a href="/support">Support</a><a href="/support#contact">Report a problem</a><a href="mailto:contact@floejournal.com">Email</a></div>
      <div><h3>Legal</h3><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div>
    </nav>
    <a class="btn btn-solid foot-cta" href="/app">Open the app ${ICON}</a>
  </div>
  <div class="foot-risk"><p><b>Risk warning.</b> Trading futures carries a high risk of losing money. Floe is a journal, not financial advice. Floe isn't connected to any of these firms, and a firm's own rules always win over this summary.</p></div>
  <p class="foot-copy">© 2026 Floe</p>
</footer>
<script type="module" src="/pages/pages.js"></script>
</body>
</html>
`;
}

const crumbs = (items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })),
});

function firmPage(firm) {
  const path = "/rules/" + firm.id;
  const checked = firmChecked(firm);
  const names = firm.plans.map((p) => p.name.replace(/ - Phase \d$/, ""));
  const plans = [...new Set(names)];
  const title = `${firm.name} rules explained: drawdown, targets and payouts · Floe`;
  const description = `${firm.name}'s ${plans.join(", ")} rules in plain English: profit targets, max loss, daily limits and payouts, taken from ${firm.name}'s own help pages.`;
  const body = `      <p class="updated">Checked ${date(checked)}</p>
      <p>Here's what ${esc(firm.name)} asks of you, plan by plan, in plain words. Every number comes from ${esc(firm.name)}'s own pages, linked under each plan. Rules change, so check <a href="${esc(firm.site)}" rel="noopener nofollow" target="_blank">${esc(firm.name)}'s site</a> before you buy or ask for a payout. Prices change with every discount, so they aren't listed here.</p>
      <p>New to the words? <a href="/rules/#terms">See what each term means</a>.</p>
      ${firm.plans.length > 1 ? `<nav class="chips rt-toc" aria-label="Plans">${firm.plans.map((p) => `<a href="#${esc(p.id)}">${esc(p.name)}</a>`).join("")}</nav>` : ""}
      ${firm.plans.map((p) => planSection(firm, p)).join("\n")}
      <div class="rt-cta"><p><b>Track these rules for you.</b> Add a ${esc(firm.name)} account to Floe and it shows the room left above your max loss, your daily limit and your payout days, from your own trades.</p><a class="btn btn-solid" href="/app">Open the app ${ICON}</a></div>`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", "@id": SITE + path, url: SITE + path, name: title, description, dateModified: checked, inLanguage: "en", isPartOf: { "@id": SITE + "/#site" }, about: { "@type": "Organization", name: firm.name, url: firm.site } },
    crumbs([["Floe", "/"], ["Firm rules", "/rules/"], [firm.name, path]]),
  ] };
  return { path, html: shell({ path, title, description, eyebrow: `<a href="/rules/">Firm rules</a>`, h1: `${firm.name} rules, explained simply`, lede: `Profit targets, max loss, daily limits and payouts for every ${esc(firm.name)} plan Floe knows, with a link to ${esc(firm.name)}'s own page for each.`, body, ld }) };
}

function indexPage() {
  const path = "/rules/";
  const title = "Prop firm rules in plain English: drawdown, targets and payouts · Floe";
  const description = `The rules of ${FIRM_PRESETS.length} prop firms explained simply: profit targets, max loss, daily limits and payouts, taken from each firm's own help pages.`;
  const newest = FIRM_PRESETS.map(firmChecked).sort().at(-1);
  const body = `      <p class="updated">Checked ${date(newest)}</p>
      <p>Each firm page below explains a firm's plans in plain words: what you need to make to pass, how much you can lose, and how payouts work. Every number comes from the firm's own help pages, never from review or comparison sites, and each plan links to the pages it came from.</p>
      <ul class="rt-firms">${FIRM_PRESETS.map((f) => `<li><a href="/rules/${esc(f.id)}"><b>${esc(f.name)}</b><span>${f.plans.length} plan${f.plans.length > 1 ? "s" : ""} · checked ${date(firmChecked(f))}</span></a></li>`).join("")}</ul>
      <h2 id="terms">What the words mean</h2>
      <dl class="rt-terms">${TERMS.map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join("")}</dl>
      <h2 id="how-we-check">How these pages stay current</h2>
      <p>Floe reads each firm's official rule pages. Every week an automatic check compares those pages with the copy last read, and a change is reviewed before these pages are updated. Some firms' sites don't allow automatic checks, so their pages are reviewed by hand. Each plan shows the date it was last checked.</p>
      <p>Firms change rules often, and their own pages always win over this summary. If you spot something out of date, <a href="/support#contact">tell us</a>.</p>`;
  const ld = { "@context": "https://schema.org", "@graph": [
    { "@type": "CollectionPage", "@id": SITE + path, url: SITE + path, name: title, description, dateModified: newest, inLanguage: "en", isPartOf: { "@id": SITE + "/#site" } },
    { "@type": "DefinedTermSet", name: "Prop firm terms", hasDefinedTerm: TERMS.map(([name, d]) => ({ "@type": "DefinedTerm", name, description: d })) },
    crumbs([["Floe", "/"], ["Firm rules", path]]),
  ] };
  return { path, html: shell({ path, title, description, eyebrow: "Firm rules", h1: "Prop firm rules, in plain English", lede: "What each firm asks of you, from the firms' own pages, with a link to check every number.", body, ld }) };
}

// Every page as { path, file, html }: /rules/ is rules/index.html (Cloudflare serves a folder's index there,
// and won't serve rules.html once a rules/ folder exists), /rules/topstep is rules/topstep.html.
export function rulePages() {
  return [indexPage(), ...FIRM_PRESETS.map(firmPage)].map((p) => ({ ...p, file: p.path.endsWith("/") ? p.path.slice(1) + "index.html" : p.path.slice(1) + ".html" }));
}
