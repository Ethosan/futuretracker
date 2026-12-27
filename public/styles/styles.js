// Style previews for Floe: the same month total and account picker, drawn in each style, one slide at a time.
const STYLES = [
  { id: "liquid", name: "Liquid glass", note: "See-through glass over a photo, soft light on the edges. Closest to Floe today." },
  { id: "bento", name: "Bento", note: "Firms as tiles of different sizes, like a control centre." },
  { id: "terminal", name: "Dark terminal", note: "Black screen, monospace numbers, one green for profit." },
  { id: "chrome", name: "Cold chrome", note: "Silver, smoke and brushed metal. Quiet and expensive." },
  { id: "brutal", name: "Brutalist", note: "Thick black lines, big type, no softening. Hard to misread." },
  { id: "forest", name: "Forest", note: "Deep green and bone, with an amber accent for warnings." },
  { id: "cobalt", name: "Cobalt", note: "One strong blue on cool white. Clean and bold." },
  { id: "night", name: "Night glass", note: "Smoked glass over the night ice photo, bright figures." },
];

const FIRMS = [
  { name: "Tradeify", short: "TDY", accounts: [
    { name: "50K Select", tag: "#0412", phase: "Funded", pnl: 1240.5 },
    { name: "50K Select", tag: "#0419", phase: "Funded", pnl: -310 },
    { name: "100K Growth", tag: "#0533", phase: "Evaluation", pnl: 2210 },
    { name: "Morning one", tag: "#0601", phase: "Evaluation", pnl: 95.25 },
  ] },
  { name: "Lucid", short: "LT", accounts: [
    { name: "25K Flex", tag: "#7781", phase: "Funded", pnl: 640 },
    { name: "50K Pro", tag: "#7790", phase: "Evaluation", pnl: -125.5 },
  ] },
  { name: "Apex", short: "APX", accounts: [{ name: "100K PA", tag: "#3307", phase: "Funded", pnl: 455 }] },
];

const money = (n) => (n < 0 ? "-" : "+") + "$" + Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function screen(style) {
  return `<div class="phone s-${style.id}" data-phone>
    <div class="scr">
      <div class="hello">Good evening</div>
      <section class="hero"><div class="hl">December</div><div class="hv pos">+$4,205.25</div><div class="hs">38 trades, 61% won</div></section>
      <section class="pick">
        <div class="lbl">New trade</div>
        <button type="button" class="now" data-open><span class="mk">TDY</span><span class="nm"><small>Tradeify</small><b>50K Select #0412</b></span><span class="chg">Change</span></button>
        <div class="steps" data-steps hidden>
          <div class="lbl">Firm</div>
          <div class="firms">${FIRMS.map((f, i) => `<button type="button" class="firm" data-firm="${i}" aria-pressed="${i === 0}"><span class="mk">${esc(f.short)}</span><span>${esc(f.name)}</span><small>${f.accounts.length}</small></button>`).join("")}</div>
          <div class="lbl">Account</div>
          <div class="rows" data-rows></div>
        </div>
      </section>
    </div>
  </div>`;
}

const rows = (f, chosen) =>
  f.accounts.map((a) => `<button type="button" class="row" data-acc="${esc(a.name + " " + a.tag)}" aria-pressed="${a.name + " " + a.tag === chosen}"><span><b>${esc(a.name)} ${esc(a.tag)}</b><small>${esc(a.phase)}</small></span><span class="v ${a.pnl < 0 ? "neg" : "pos"}">${money(a.pnl)}</span></button>`).join("");

const deck = document.querySelector("[data-deck]");
deck.innerHTML = STYLES.map((s, i) => `<section class="slide" data-slide="${i}" aria-label="${esc(s.name)}">${screen(s)}<p class="note">${esc(s.note)}</p></section>`).join("");

for (const phone of deck.querySelectorAll("[data-phone]")) {
  let firm = FIRMS[0];
  let chosen = "50K Select #0412";
  const draw = () => (phone.querySelector("[data-rows]").innerHTML = rows(firm, chosen));
  draw();
  phone.addEventListener("click", (e) => {
    const steps = phone.querySelector("[data-steps]");
    if (e.target.closest("[data-open]")) {
      steps.hidden = !steps.hidden;
      return;
    }
    const fb = e.target.closest("[data-firm]");
    if (fb) {
      firm = FIRMS[+fb.dataset.firm];
      for (const b of phone.querySelectorAll("[data-firm]")) b.setAttribute("aria-pressed", String(b === fb));
      return draw();
    }
    const rb = e.target.closest("[data-acc]");
    if (rb) {
      chosen = rb.dataset.acc;
      phone.querySelector(".now .mk").textContent = firm.short;
      phone.querySelector(".now small").textContent = firm.name;
      phone.querySelector(".now b").textContent = chosen;
      steps.hidden = true;
    }
  });
}

// Which slide is in view, for the name under the deck and the arrows.
const nameEl = document.querySelector("[data-name]");
const countEl = document.querySelector("[data-count]");
let current = 0;
const show = (i) => {
  current = i;
  nameEl.textContent = STYLES[i].name;
  countEl.textContent = `${i + 1} of ${STYLES.length}`;
};
show(0);
const seen = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) show(+en.target.dataset.slide);
}, { root: deck, threshold: 0.6 });
for (const s of deck.querySelectorAll("[data-slide]")) seen.observe(s);
const go = (i) => deck.children[Math.max(0, Math.min(STYLES.length - 1, i))].scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", inline: "center", block: "nearest" });
document.querySelector("[data-prev]").addEventListener("click", () => go(current - 1));
document.querySelector("[data-next]").addEventListener("click", () => go(current + 1));
addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") go(current + 1);
  if (e.key === "ArrowLeft") go(current - 1);
});
