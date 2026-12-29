import { app, saveRecords } from "../store.js";
import { accountMetrics, tradesForAccount, ACTIVE } from "../model.js";
import { choices, preferences, profile, prompts, reply, topicFor, mentorSummary } from "../mentor.js";
import { storageMode } from "../../state.js";
import { getToken } from "../../google/auth.js";
import { esc, toast } from "../ui.js";
import "./mentor.css";

// Only the preferences go into journal storage. Keep questions in the current view.
const sessions = new WeakMap();
function session() {
  if (!sessions.has(app.meta)) sessions.set(app.meta, {});
  return sessions.get(app.meta);
}

// An original little seal on an ice floe.
const seal = `<svg class="seal" viewBox="0 0 88 80" aria-hidden="true">
  <ellipse cx="44" cy="68" rx="41" ry="9" fill="#89d4fa"/>
  <path d="M9 65Q16 41 28 48L61 42Q73 36 80 16Q91 46 71 55L77 66Q44 76 9 65" fill="#94c8ef" stroke="#24476b" stroke-width="2.5"/>
  <path d="M16 62Q9 51 12 33Q15 9 41 9Q69 9 70 37Q71 51 63 62" fill="#e3f6ff" stroke="#24476b" stroke-width="2.5"/>
  <g fill="#143755"><circle cx="28" cy="35" r="4"/><circle cx="54" cy="35" r="4"/><path d="M36 40Q41 37 46 40Q41 48 36 40"/></g>
  <path d="M34 45Q36 50 41 44Q46 50 48 45" stroke="#143755" stroke-width="2" fill="none"/>
  <path d="M19 43h6m31 0h6" stroke="#ff998a" stroke-width="5" stroke-linecap="round"/>
  <path d="M24 57Q10 66 24 70L34 65M55 57Q70 66 55 70L46 65" fill="#e3f6ff" stroke="#24476b" stroke-width="2.5"/>
</svg>`;

export function identity(chat = false) {
  const prefs = preferences(app.settings.mentor);
  return `<details class="mentor-prefs" ${session().expanded === chat ? "open" : ""}>
    <summary>${chat ? "Change identity" : "Mentor identity"} <span>${choices.focus[1][prefs.focus]} · ${choices.tone[1][prefs.tone]}</span></summary>
    ${Object.entries(choices).map(([key, [title, values]]) => `<fieldset><legend>${title}</legend>
      ${Object.entries(values).map(([value, label]) => `<button type="button" data-pref="${key}" value="${value}" aria-pressed="${prefs[key] === value}">${label}</button>`).join("")}
    </fieldset>`).join("")}
    <p class="caption">Applies across this journal. Change it anytime.</p>
    ${chat ? "" : '<a class="link" href="#insights/mentor">Open mentor chat →</a>'}
  </details>`;
}

export function bindIdentity(root, chat = false) {
  const panel = root.querySelector(".mentor-prefs"), state = session();
  panel.ontoggle = () => { if (panel.isConnected) state.expanded = panel.open ? chat : undefined; };
  panel.onclick = async e => {
    const button = e.target.closest("[data-pref]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    state.expanded = chat;
    const mentor = { ...preferences(app.settings.mentor), [button.dataset.pref]: button.value };
    const log = root.querySelector(".mentor-log");
    const draft = root.querySelector(".mentor form input")?.value;
    panel.querySelectorAll("button").forEach(b => b.disabled = true);
    try {
      await saveRecords({ ...app.settings, mentor });
      if (state !== session()) return;
      const next = document.querySelector(".mentor-log");
      if (log && next && log !== next) {
        // Keep the previous turns, then show the new focus in the chosen voice.
        if (log.children.length > 1) next.prepend(...Array.from(log.children));
        next.scrollTop = next.scrollHeight;
        document.querySelector(".mentor form input").value = draft;
      }
      document.querySelector(`.mentor-prefs button[value="${button.value}"]`)?.focus({preventScroll:true});
    } catch {
      panel.querySelectorAll("button").forEach(b => b.disabled = false);
      toast("Couldn’t save your mentor preferences. Please try again.");
    }
  };
}

// Use an already installed browser model for unfamiliar wording. It sees only the
// question and selects a topic. It cannot generate numbers or trading advice.
async function classify(question) {
  const ai = globalThis.LanguageModel;
  if (!ai || await ai.availability() !== "available") return null;
  const model = await ai.create();
  try {
    const label = await model.prompt("Classify this journal question. Return exactly one word: growth (trade frequency), risk (drawdown), days (winning days), payout, reward (R multiple), unknown. Question: " + question);
    const key = label.trim().toLowerCase();
    return Object.hasOwn(prompts, key) ? key : null;
  } finally { model.destroy(); }
}

async function remote(payload) {
  const token = await getToken({interactive:false});
  if (!token) return null;
  const res = await fetch("/api/mentor", {
    method:"POST", redirect:"error", signal:AbortSignal.timeout(20000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify(payload),
  });
  return res.ok ? res.json() : null;
}

export function mentorChat() {
  const state = session(), prefs = preferences(app.settings.mentor);
  const accounts = app.accounts.filter(a => ACTIVE.has(a.status) && a.firm !== "paper");
  const account = accounts.find(a => a.id === state.account) || accounts[0];
  const m = account && accountMetrics(account, app.enriched, app.txns);
  const p = profile(account ? tradesForAccount(account, app.enriched).filter(t => !m.from || t.date >= m.from) : app.enriched);
  const answer = topic => reply(topic, p, m, prefs.tone);
  const n = p.frequency.length;
  return { html: `<div class="mentor card">
    <header>${seal}<div><h2>Hi, I’m Pip!</h2><p>Your Floe mentor · ${n} logged session${n === 1 ? "" : "s"}</p></div></header>
    ${account ? `<label>Account · ${esc(m.phase)} <select aria-label="Mentor account">${accounts.map(a => `<option value="${esc(a.id)}" ${a === account ? "selected" : ""}>${esc(a.label)}</option>`).join("")}</select></label>` : "<p>All journal trades</p>"}
    ${identity(true)}
    <div class="mentor-log" role="log" aria-label="Mentor conversation" tabindex="0"><p>${esc(answer(prefs.focus))}</p></div>
    <div class="mentor-prompts">${Object.entries(prompts).map(([id,title]) => `<button data-ask="${id}">${title}</button>`).join("")}</div>
    <div data-remote hidden>
      <label><input type="checkbox"> Ask with DeepSeek</label>
      <p class="caption">Shares your question, last AI exchange, coaching preferences and summary stats including losses, R, drawdown and payout progress. Leave out personal details. AI can make mistakes.</p>
    </div>
    <form><input class="text-input" aria-label="Ask Pip" maxlength="250" required placeholder="Ask about your journal…"><button class="btn primary">Ask</button></form>
    <footer>On-device by default · Recorded trades only · Questions clear when you leave.</footer>
  </div>`,
  after(root) {
    bindIdentity(root,true);
    const box = root.querySelector(".mentor"), log = box.querySelector(".mentor-log");
    const select = box.querySelector("select"), form = box.querySelector("form");
    const disclosure = box.querySelector("[data-remote]"), optIn = disclosure.querySelector("input");
    let previous;
    if (storageMode() === "cloud" && !app.demo) {
      remote({action:"status"}).then(result => {
        if (result?.available) disclosure.hidden = false;
      }).catch(() => {});
    }
    optIn.onchange = () => {
      if (!optIn.checked) previous = undefined;
      form.querySelector("button").textContent = optIn.checked ? "Ask AI" : "Ask";
    };
    if (select) select.onchange = () => {
      state.account = select.value;
      root.querySelector('[data-tab="mentor"]').click();
      root.querySelector(".mentor select").focus({preventScroll:true});
    };
    async function ask(question, topic) {
      const user = document.createElement("p"), bot = document.createElement("p");
      user.className = "mentor-user";
      user.textContent = question;
      bot.textContent = "Let me check…";
      log.append(user,bot);
      log.scrollTop = log.scrollHeight;
      let fallback = "";
      if (!disclosure.hidden && optIn.checked) {
        optIn.disabled = true;
        box.querySelectorAll("form button,[data-ask]").forEach(b => b.disabled = true);
        const result = await remote({action:"ask",question,previous,...prefs,stage:m?.phase || "none",stats:mentorSummary(p,m)}).catch(()=>null);
        optIn.disabled = false;
        box.querySelectorAll("form button,[data-ask]").forEach(b => b.disabled = false);
        if (result?.answer) {
          previous = {question,answer:result.answer};
          bot.textContent = "Pip · DeepSeek — " + result.answer;
          log.scrollTop = log.scrollHeight;
          return;
        }
        fallback = "DeepSeek is unavailable. Here’s my local check. ";
      }
      if (!topic) topic = await classify(question).catch(() => null);
      bot.textContent = fallback + answer(topic);
      log.scrollTop = log.scrollHeight;
    }
    box.querySelectorAll("[data-ask]").forEach(b => b.onclick = () => ask(b.textContent,b.dataset.ask));
    form.onsubmit = e => {
      e.preventDefault();
      const question = form.elements[0].value.trim();
      if (question) ask(question, topicFor(question));
      form.reset();
    };
  }};
}
