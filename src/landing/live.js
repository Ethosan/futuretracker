// The landing page's live parts: the market clock strip, the hero's status chip and screen cycle,
// the copy-trade simulator, the 24-hour trading clock, "make it yours" and small pointer effects.
// Clock and preview calculations run locally.

export function initLive(k) {
  const { $, $$, still, money, seg, firmIcon, futuresStatus, nySession, span, upcomingClosures, nyTime, nyClock } = k;
  const store = { get: (n) => { try { return localStorage.getItem(n); } catch { return null; } }, set: (n, v) => { try { localStorage.setItem(n, v); } catch { /* private mode */ } } };

  // ---- Time zones ----
  const tzWall = (tz, at) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
    return { h: +p.hour, m: +p.minute, s: +p.second, off: Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(at.getTime() / 60000) * 60000) / 60000) };
  };
  const pad = (n) => String(n).padStart(2, "0");
  const hm = (w, secs) => `${pad(w.h)}:${pad(w.m)}${secs ? ":" + pad(w.s) : ""}`;
  const localOff = (at) => -at.getTimezoneOffset();
  const offLabel = (min) => `UTC${min >= 0 ? "+" : "−"}${Math.floor(Math.abs(min) / 60)}${Math.abs(min) % 60 ? ":" + pad(Math.abs(min) % 60) : ""}`;
  const nyLine = (at) => {
    const s = nySession(at);
    return s.open ? `NY ${s.early ? "closes early" : "closes"} in ${span(s.ms)}` : `NY opens in ${span(s.ms)}`;
  };

  // Local day and time for a moment: "Fri 1 Jan, 02:00".
  const localWhen = (d) => `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const nextClosureStrip = (at) => {
    const n = upcomingClosures(nyClock(at).day, 2).find((p) => nyTime(p.day, 0) > at - 864e5);
    if (!n) return "";
    const what = n.futures === "closed" ? "ALL CLOSED" : n.stocks === "early" ? "HALF DAY" : "STOCKS CLOSED, FUTURES SHORT";
    return `<span>NEXT: <b>${n.name.toUpperCase()}</b> · ${new Date(n.day + "T12:00:00Z").toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).toUpperCase()} · ${what}</span>`;
  };

  // ---- Market clock strip ----
  const clock = $("[data-clock]");
  const promo = $("[data-offer]");
  const pause = $("[data-pause]");
  promo.addEventListener("click", () => $("#year-planner").showModal());
  pause.addEventListener("click", () => {
    const paused = document.documentElement.classList.toggle("tapes-paused");
    pause.setAttribute("aria-label", paused ? "Resume tickers" : "Pause tickers");
    $("path", pause).setAttribute("d", paused ? "M4 2v12l9-6z" : "M5 3v10M11 3v10");
  });
  let lastMinute;
  const paintClock = () => {
    const at = new Date();
    const f = futuresStatus(at);
    const minute = Math.floor(at.getTime() / 60000);
    if (minute !== lastMinute) {
      lastMinute = minute;
      promo.hidden = at < new Date(2026, 11, 26) || at >= new Date(2027, 1, 1);
      const row = `<span>Local <b>${pad(at.getHours())}:${pad(at.getMinutes())}</b></span>`
        + `<span class="${f.state === "open" ? "on" : "off"}"><i></i>${f.label}</span>`
        + [["New York", "America/New_York"], ["Chicago", "America/Chicago"], ["London", "Europe/London"], ["Singapore", "Asia/Singapore"], ["Tokyo", "Asia/Tokyo"]]
          .map(([city, tz]) => `<span>${city} <b>${hm(tzWall(tz, at))}</b></span>`).join("")
        + `<span>${nyLine(at)}</span>`
        + nextClosureStrip(at);
      clock.innerHTML = `<div>${row}</div>` + `<div aria-hidden="true">${row}</div>`.repeat(3);
    }
    const chip = $("[data-status]");
    if (chip) {
      $("[data-status-text]", chip).textContent = `${f.label} · ${nyLine(at)}`;
      chip.classList.toggle("closed", f.state !== "open");
    }
  };
  paintClock();
  setInterval(paintClock, 1000);

  // Keep the captions and the preview link together with each demo capture.
  const screens = [
    ["accounts", "Accounts", "11 active accounts across four firms", [
      ["ok", "+$1,174 net", "Payouts less fees"],
      ["blue", "5 funded", "6 in evaluation"],
      ["warn", "Tradeify 50K", "At the drawdown floor"]]],
    ["connections", "Connections", "Choose a trading platform to import trades", [
      ["blue", "Tradovate", "Preview a report"],
      ["ok", "TopstepX", "API or file import"],
      ["blue", "Floe Recorder", "Capture closed trades"]]],
    ["trades", "Trades", "Three MNQ trades on December 28", [
      ["blue", "129 trades", "Copies grouped"],
      ["ok", "+$316 pullback", "MNQ at 10:06"],
      ["warn", "Chased entries", "−$188 combined"]]],
    ["insights", "Insights", "Equity curve and performance by session", [
      ["ok", "+$1,479 net", "1.29 profit factor"],
      ["blue", "Asia session", "+$41 per trade"],
      ["warn", "Tuesdays", "−$31 per trade"]]],
    ["money", "Payouts", "Payout calendar and remaining requirements", [
      ["blue", "Next 2 weeks", "$370 projected"],
      ["ok", "Lucid 50K", "2 winning days left"],
      ["blue", "Tradeify 50K", "5 winning days left"]]],
  ];
  const image = $("[data-hero-img]");
  const floats = $("[data-floats]");
  const pager = $("[data-pager]");
  if (image && floats && pager) {
    const holder = image.closest(".hero-phone");
    const link = $("a", pager);
    const toggle = $("[data-play]", pager);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let at = 0, playing = !motion.matches, visible = false, timer;
    function schedule() {
      clearTimeout(timer);
      const running = playing && visible && !document.hidden;
      holder.classList.toggle("paused", !running);
      toggle.setAttribute("aria-label", playing ? "Pause previews" : "Play previews");
      toggle.classList.toggle("playing", playing);
      if (running) timer = setTimeout(() => show(at + 1), 6000);
    }
    function show(index, animate = true) {
      at = (index + screens.length) % screens.length;
      const [route, title, description, notes] = screens[at];
      image.src = `/landing/shots/preview-${route}.jpg`;
      image.alt = title + ", " + description;
      link.href = "/app?demo#" + route;
      link.setAttribute("aria-label", "Explore " + title + " in the demo");
      $("span", link).textContent = title;
      floats.innerHTML = notes.map(([tone, heading, detail], j) =>
        `<div class="float f${j + 1}"><i class="dot ${tone}"></i><b>${heading}</b><span>${detail}</span></div>`).join("");
      if (animate && !motion.matches) {
        image.animate([{ opacity: .5 }, { opacity: 1 }], 230);
        $$(".float", floats).forEach((note, j) => note.animate([
          { opacity: 0, transform: `translate(${j === 1 ? -12 : 12}px,8px) scale(.96)` },
          { opacity: 1, transform: "none" }
        ], { duration: 250, delay: j * 65, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" }));
      }
      schedule();
    }
    function select(delta, animate) {
      playing = false;
      show(at + delta, animate);
    }
    for (const button of $$("[data-shift]", pager)) {
      button.onclick = e => select(Number(button.dataset.shift), e.detail > 0);
    }
    toggle.onclick = () => { playing = !playing; schedule(); };
    pager.addEventListener("focusin", e => {
      if (e.target !== toggle) { playing = false; schedule(); }
    });
    let start;
    image.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0) return;
      start = e.clientX;
      image.setPointerCapture(e.pointerId);
    });
    image.addEventListener("pointerup", e => {
      if (!image.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - start;
      if (Math.abs(dx) > 40) select(dx < 0 ? 1 : -1, true);
    });
    motion.addEventListener("change", () => { playing = !motion.matches; schedule(); });
    document.addEventListener("visibilitychange", schedule);
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .25;
      schedule();
    }, { threshold: .25 }).observe(holder);
    show(0, false);
    for (const [route] of screens.slice(1)) new Image().src = `/landing/shots/preview-${route}.jpg`;
  }

  // ---- Copy-trade simulator ----
  // Example accounts with simplified rules: trailing drawdown room that never grows past its max,
  // a profit target (evaluation) or payout threshold (funded), and winning days toward a payout.
  const START = () => [
    { key: "tradeify", name: "Tradeify 50K", sub: "#01 · funded", room: 1077, roomMax: 2000, mid: 210, midMax: 250, midName: "Payout threshold", days: 4, daysMax: 5, funded: true, on: true },
    { key: "lucid", name: "Lucid 50K", sub: "#07 · funded", room: 1631, roomMax: 2000, mid: 162, midMax: 500, midName: "Payout threshold", days: 3, daysMax: 5, funded: true, on: true },
    { key: "pace", name: "Pace 50K", sub: "#02 · evaluation", room: 1850, roomMax: 2000, mid: 1240, midMax: 3000, midName: "Profit target", days: 0, daysMax: 0, funded: false, on: true },
  ];
  const PER_POINT = { MNQ: 2, MES: 5 };
  const simEl = $("[data-sim-accts]");
  if (simEl) {
    const sim = { accts: START(), inst: "MNQ", side: "long", qty: 2, pts: 20, log: [], day: 0, last: null };
    const C = (r) => 2 * Math.PI * r;
    const state = (a) => {
      if (a.room <= 0) return ["bad", "Breached"];
      if (!a.funded && a.mid >= a.midMax) return ["ok", "Passed"];
      if (a.funded && a.mid >= a.midMax && a.days >= a.daysMax) return ["ok", "Payout ready"];
      if (a.room < a.roomMax * .25) return ["warn", "At risk"];
      return ["blue", "On track"];
    };
    const ring = (cls, r, k) => `<circle class="rt" cx="60" cy="60" r="${r}"/><circle class="rr ${cls}" cx="60" cy="60" r="${r}" style="stroke-dasharray:${C(r)};stroke-dashoffset:${C(r) * (1 - Math.max(.004, Math.min(1, k)))}"/>`;
    const paint = () => {
      simEl.innerHTML = sim.accts.map((a, i) => {

        const [tone, label] = state(a);
        const low = a.room < a.roomMax * .25 ? " low" : "";
        return `<li class="acct${a.on ? "" : " off"}" data-i="${i}" role="checkbox" aria-checked="${a.on}" tabindex="0" aria-label="${a.name}, copy trades to it">
          <div class="acct-top">${firmIcon(a.key, 28)}${a.name}<span class="copy" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="m2.5 6.2 2.3 2.3 4.7-5"/></svg></span></div>
          <div class="acct-sub">${a.sub}</div>
          <svg class="rings" viewBox="0 0 120 120" aria-hidden="true">${ring("r1" + low, 52, Math.max(0, a.room) / a.roomMax)}${ring("r2", 40, Math.max(0, a.mid) / a.midMax)}${ring("r3", 28, a.funded ? a.days / a.daysMax : 0)}</svg>
          <div class="acct-lines">
            <div><span>Room</span><b>${money(Math.max(0, a.room))}</b></div>
            <div><span>${a.funded ? "Threshold" : "Target"}</span><b>${money(Math.max(0, a.mid))} / ${money(a.midMax)}</b></div>
            <div><span>Payout</span><b>${a.funded ? `${a.days} of ${a.daysMax} days` : "After you pass"}</b></div>
          </div>
          <span class="acct-state ${tone}">${label}</span>
          <span class="delta" data-delta></span>
        </li>`;
      }).join("");
      const day = $('[data-out="simDay"]');
      day.textContent = (sim.day > 0 ? "+" : sim.day < 0 ? "−" : "") + money(Math.abs(sim.day));
      day.style.color = sim.day > 0 ? "var(--ok)" : sim.day < 0 ? "#b3361f" : "";
      $('[data-out="simQty"]').textContent = sim.qty;
    };
    const toast = (tone, head, text) => {
      const box = $("[data-toasts]");
      const t = document.createElement("div");
      t.className = `toast ${tone}`;
      t.innerHTML = `<i></i><div><b>${head}</b>${text}</div>`;
      box.appendChild(t);
      setTimeout(() => t.remove(), 4300);
      while (box.children.length > 3) box.firstChild.remove();
    };
    const logRow = (r) => {
      const ol = $("[data-sim-log]");
      $(".empty", ol)?.remove();
      const li = document.createElement("li");
      const sign = r.total > 0 ? "+" : r.total < 0 ? "−" : "";
      li.innerHTML = `<span class="side ${r.side}">${r.side === "long" ? "L" : "S"}</span>
        <span>${r.inst} ${r.side}${r.habit ? `<span class="habit">${r.habit}</span>` : ""}<small>${r.pts > 0 ? "+" : "−"}${Math.abs(r.pts)} pts · ${r.n > 1 ? `copied to ${r.n} accounts` : "1 account"}</small></span>
        <span class="amt ${r.total >= 0 ? "pos" : "neg"}">${sign}${money(Math.abs(r.total))}${r.n > 1 ? `<small>${sign}${money(Math.abs(r.total / r.n))} each</small>` : ""}</span>`;
      ol.prepend(li);
      while (ol.children.length > 4) ol.lastChild.remove();
    };
    const logTrade = () => {
      const on = sim.accts.filter((a) => a.on && a.room > 0);
      if (!on.length) return toast("warn", "Nothing to copy to", "Tick at least one account that's still open.");
      // Revenge: right after a loss, at the same size or bigger.
      const habit = sim.last && sim.last.total < 0 && sim.qty >= sim.last.qty ? "Revenge?" : "";
      let total = 0;
      const before = sim.accts.map(state);
      on.forEach((a) => {
        const slip = Math.round((Math.random() - .5) * 6);
        const pnl = sim.pts * PER_POINT[sim.inst] * sim.qty + slip;
        total += pnl;
        a.room = pnl > 0 ? Math.min(a.roomMax, a.room + pnl) : a.room + pnl;
        a.mid = a.mid + pnl;
        if (a.funded && pnl >= 100) a.days = Math.min(a.daysMax, a.days + 1);
        a._pnl = pnl;
      });
      sim.day += total;
      const row = { inst: sim.inst, side: sim.side, pts: sim.pts, n: on.length, total, habit, qty: sim.qty };
      sim.last = row;
      paint();
      logRow(row);
      sim.accts.forEach((a, i) => {
        if (a._pnl === undefined) return;
        const li = simEl.children[i];
        li.classList.add("hit");
        const d = $("[data-delta]", li);
        d.textContent = (a._pnl >= 0 ? "+" : "−") + money(Math.abs(a._pnl));
        d.className = `delta show ${a._pnl >= 0 ? "pos" : "neg"}`;
        delete a._pnl;
        const label = state(a)[1];
        if (label !== before[i][1]) {
          if (label === "Breached") toast("bad", "Rule broken", `${a.name} hit its drawdown floor.`);
          else if (label === "At risk") toast("warn", "Rule alert", `${a.name} is ${money(a.room)} above the floor.`);
          else if (label === "Payout ready") toast("ok", "Payout ready", `${a.name} can request a payout.`);
          else if (label === "Passed") toast("ok", "Evaluation passed", `${a.name} reached its profit target.`);
        }
      });
      if (habit) toast("warn", "Habit tag", "Back in right after a loss, at the same size or bigger.");
    };
    seg("simInst", (v) => { sim.inst = v; });
    seg("simSide", (v) => { sim.side = v; });
    seg("simPts", (v) => { sim.pts = +v; });
    $$("[data-step]").forEach((b) => b.addEventListener("click", () => { sim.qty = Math.max(1, Math.min(10, sim.qty + +b.dataset.step)); $('[data-out="simQty"]').textContent = sim.qty; }));
    $("[data-sim-go]")?.addEventListener("click", logTrade);
    $("[data-sim-reset]")?.addEventListener("click", () => {
      sim.accts = START(); sim.day = 0; sim.last = null; paint();
      $("[data-sim-log]").innerHTML = '<li class="empty">No trades yet. Log one.</li>';
    });
    const flip = (li) => { const a = sim.accts[+li.dataset.i]; a.on = !a.on; li.classList.toggle("off", !a.on); li.setAttribute("aria-checked", String(a.on)); };
    simEl.addEventListener("click", (e) => { const li = e.target.closest(".acct"); if (li) flip(li); });
    simEl.addEventListener("keydown", (e) => { const li = e.target.closest(".acct"); if (li && (e.key === " " || e.key === "Enter")) { e.preventDefault(); flip(li); } });
    paint();
  }

  // ---- 24-hour trading clock in the visitor's own time zone ----
  const dial = $("[data-dial]");
  if (dial) {
    // Example win rates by New York hour (0 to 23); null where there are too few trades.
    const WIN = [48, 44, 52, 50, null, null, 41, 55, 53, 57, 61, 54, 46, null, null, 38, 31, 36, 52, 47, null, 56, 58, 45];
    const BAD_NY = 16; // 4 PM New York: the example worst hour
    const NS = "http://www.w3.org/2000/svg";
    const cx = 160, cy = 160;
    const ang = (m) => (m / 1440) * 2 * Math.PI - Math.PI / 2;
    const pt = (m, r) => [cx + r * Math.cos(ang(m)), cy + r * Math.sin(ang(m))];
    const arc = (m0, m1, r) => {
      const len = ((m1 - m0) % 1440 + 1440) % 1440 || 1440;
      const [x0, y0] = pt(m0, r), [x1, y1] = pt(m0 + len, r);
      return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${len > 720 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
    };
    const toLocal = (tz, h, m, at) => (((h * 60 + m - tzWall(tz, at).off + localOff(at)) % 1440) + 1440) % 1440;
    let sel = null;
    const up = $("[data-upcoming]");
    const t12 = (m) => `${(Math.floor(m / 60) % 12) || 12}${m % 60 ? ":" + pad(m % 60) : ""} PM`;
    const localHM = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const paintUpcoming = (at) => {
      if (!up) return;
      const list = upcomingClosures(nyClock(at).day, 4);
      up.innerHTML = list.map((p) => {
        const d = new Date(p.day + "T12:00:00Z");
        const tags = [];
        if (p.stocks === "closed") tags.push(`<span class="tag shut">Stocks closed</span>`);
        if (p.stocks === "early") tags.push(`<span class="tag short">Stocks close ${t12(p.stocksClose)} NY · ${localHM(nyTime(p.day, p.stocksClose))} yours</span>`);
        if (p.futures === "closed") tags.push(`<span class="tag shut">Futures closed</span>`);
        if (p.futures === "short") tags.push(`<span class="tag short">Futures stop ${t12(p.futuresClose)} NY · ${localHM(nyTime(p.day, p.futuresClose))} yours</span>`);
        return `<li><span class="d"><small>${d.toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })}</small>${d.getUTCDate()}<small>${d.toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}</small></span><span><b>${p.name}</b><span class="tags">${tags.join("")}</span></span></li>`;
      }).join("");
    };
    const draw = () => {
      const at = new Date();
      const nowM = at.getHours() * 60 + at.getMinutes() + at.getSeconds() / 60;
      const ny = (h, m = 0) => toLocal("America/New_York", h, m, at);
      const bands = [
        ["#f0a43a", toLocal("Asia/Tokyo", 9, 0, at), toLocal("Asia/Tokyo", 15, 0, at), 124],
        ["#0e9fb0", toLocal("Europe/London", 8, 0, at), toLocal("Europe/London", 16, 30, at), 110],
        ["#0b6fe8", ny(9, 30), ny(16), 96],
      ];
      let svg = "";
      for (let h = 0; h < 24; h++) {
        const [x0, y0] = pt(h * 60, 140), [x1, y1] = pt(h * 60, h % 6 ? 146 : 150);
        svg += `<line class="tick${h % 6 ? "" : " major"}" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`;
        if (h % 3 === 0) { const [tx, ty] = pt(h * 60, 132); svg += `<text class="hl" x="${tx}" y="${ty}">${pad(h)}</text>`; }
      }
      svg += `<path class="band" d="${arc(ny(BAD_NY), ny(BAD_NY + 1), 82)}" stroke="#e4603b" stroke-width="12" stroke-dasharray="3 3"/>`;
      svg += `<path class="band" d="${arc(ny(17), ny(18), 138)}" stroke="#8a97a8" stroke-width="5" stroke-dasharray="3 2"/>`;
      for (const [c, a, b, r] of bands) svg += `<path class="band" d="${arc(a, b, r)}" stroke="${c}" stroke-width="9" opacity=".9"/>`;
      for (let h = 0; h < 24; h++) {
        const [ax, ay] = pt(h * 60, 64), [bx, by] = pt(h * 60, 152), [cx2, cy2] = pt(h * 60 + 60, 152), [dx, dy] = pt(h * 60 + 60, 64);
        svg += `<path class="wedge${sel === h ? " sel" : ""}" data-h="${h}" d="M${ax} ${ay} L${bx} ${by} A152 152 0 0 1 ${cx2} ${cy2} L${dx} ${dy} A64 64 0 0 0 ${ax} ${ay}Z"><title>${pad(h)}:00</title></path>`;
      }
      const [hx, hy] = pt(nowM, 146);
      svg += `<line class="hand" x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}"/><circle class="knob" cx="${hx}" cy="${hy}" r="5"/>`;
      svg += `<circle cx="${cx}" cy="${cy}" r="58" fill="rgba(255,255,255,.85)"/>`;
      svg += `<text class="c-time" x="${cx}" y="${cy + 6}">${pad(at.getHours())}:${pad(at.getMinutes())}</text>`;
      svg += `<text class="c-sub" x="${cx}" y="${cy + 26}">YOUR TIME · ${offLabel(localOff(at))}</text>`;
      svg += `<text class="c-sub" x="${cx}" y="${cy - 26}">${futuresStatus(at).state === "open" ? "FUTURES OPEN" : "FUTURES CLOSED"}</text>`;
      dial.innerHTML = svg;
      const f = futuresStatus(at);
      $('[data-out="cFut"]').textContent = f.label.replace(/^Futures /, "").replace(/^./, (c) => c.toUpperCase());
      $('[data-out="cNy"]').textContent = nyLine(at).replace(/^NY /, "").replace(/^./, (c) => c.toUpperCase());
      $('[data-out="cNextL"]').textContent = f.state === "open" ? "Futures close" : "Futures reopen";
      $('[data-out="cNext"]').textContent = f.until ? `${localWhen(f.until)} · in ${span(f.until - at)}` : "";
      paintUpcoming(at);
    };
    dial.addEventListener("click", (e) => {
      const w = e.target.closest(".wedge");
      if (!w) return;
      sel = +w.dataset.h;
      const at = new Date();
      const nyH = Math.floor(((((sel * 60 - localOff(at) + tzWall("America/New_York", at).off) % 1440) + 1440) % 1440) / 60);
      const wr = WIN[nyH];
      const h12 = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
      $('[data-out="cHour"]').textContent = wr == null ? `${pad(sel)}:00 · too few trades to say` : `${pad(sel)}:00 (${h12(nyH)} NY) · you win ${wr}% of trades${nyH === BAD_NY ? ", your worst hour" : ""}`;
      draw();
    });
    draw();
    setInterval(draw, 30000);
  }

  // ---- Scenes ease with the scroll ----
  if (!still) {
    const scenes = $$(".scene");
    let ticking = false;
    const par = () => {
      ticking = false;
      const vh = innerHeight;
      for (const el of scenes) {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) continue;
        const t = (r.top + r.height / 2 - vh / 2) / vh;         // -1 above the middle, +1 below
        el.style.setProperty("--par", `${(t * -24).toFixed(1)}px`);
      }
    };
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(par); } }, { passive: true });
    par();
  }

  // ---- Make it yours: a name and a backdrop, kept on this device ----
  const stage = $("[data-yours-stage]");
  if (stage) {
    const nameIn = $("[data-yours-name]");
    const scenes = ["dawn", "noon", "aurora", "fjord", "bluehour"];
    const greet = () => {
      const h = new Date().getHours();
      const part = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
      const n = (nameIn.value || "").trim().slice(0, 24);
      $('[data-out="yGreet"]').textContent = n ? `${part}, ${n}` : part;
      $('[data-out="yDate"]').textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
      $('[data-out="yNy"]').textContent = nyLine(new Date());
    };
    const applyScene = (v) => {
      if (!scenes.includes(v)) v = "dawn";
      const set = (n) => `image-set(url(/landing/${n}-1920.webp) 1x, url(/landing/${n}-3840.webp) 2x)`;
      stage.style.setProperty("--yscene", set(v));
      for (const el of $$(".hero, .final")) el.style.setProperty("--scene", set(el.classList.contains("final") && v === "dawn" ? "bluehour" : v));
      store.set("ft-landing-scene", v);
    };
    nameIn.value = store.get("ft-landing-name") || "";
    nameIn.addEventListener("input", () => { store.set("ft-landing-name", nameIn.value.trim().slice(0, 24)); greet(); });
    const saved = store.get("ft-landing-scene");
    if (saved && scenes.includes(saved)) {
      $$('[data-group="scene"] button').forEach((b) => b.setAttribute("aria-checked", String(b.dataset.v === saved)));
      applyScene(saved);
    }
    seg("scene", applyScene);
    greet();
    setInterval(greet, 60000);
  }

  // ---- Scroll progress and magnetic buttons ----
  const bar = $(".progress");
  const onScroll = () => { const h = document.documentElement; bar?.style.setProperty("--p", String(h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight))); };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  if (!still && matchMedia("(hover: hover)").matches) {
    for (const b of $$(".btn-solid")) {
      b.addEventListener("pointermove", (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .12}px, ${(e.clientY - r.top - r.height / 2) * .18}px)`; });
      b.addEventListener("pointerleave", () => { b.style.transform = ""; });
    }
  }
}
