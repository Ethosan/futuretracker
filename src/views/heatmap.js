// Heatmap screen: daily P&L calendar for a year, with a monthly summary.
import { money, plural, posNeg, isoDate } from "../format.js";
import { state, visibleTrades } from "../state.js";
import "../performance.css";
import { performancePanel, dayRecap } from "./performance.js";
import { dailyTotals } from "../stats.js";
import { $ } from "../ui.js";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

const pad2 = (n) => String(n).padStart(2, "0");

function cellStyle(day, maxAbs) {
  if (!day) {
    return "";
  }
  const alpha = (0.2 + Math.min(Math.abs(day.pnl) / maxAbs, 1) * 0.75).toFixed(
    2,
  );
  return day.pnl > 0
    ? `background:rgba(24,165,122,${alpha})`
    : day.pnl < 0
      ? `background:rgba(255,107,107,${alpha})`
      : "background:rgba(255,193,102,0.4)";
}

let selectedDay,
  month,
  annual = false;

function compactDay(value) {
  return new Intl.NumberFormat("en-US", {
    signDisplay: "exceptZero",
    notation: "compact",
    maximumFractionDigits:
      Math.abs(value) < 10 ? 2 : Math.abs(value) < 1000 ? 0 : 1,
  }).format(value);
}

function dailyCurve(days, dates) {
  if (dates.length < 2) return "";
  const totals = [0];
  for (const date of dates) totals.push(totals.at(-1) + days[date].pnl);
  const low = Math.min(...totals),
    range = Math.max(...totals) - low;
  if (!range) return "";
  const points = totals
    .map((n, i) =>
      [(i * 148) / dates.length, 33 - (30 * (n - low)) / range].join(","),
    )
    .join(" ");
  return `<svg class="equity-strip ${posNeg(totals.at(-1))}" viewBox="0 0 148 36" role="img" aria-label="Cumulative journal P&amp;L by active day"><polyline fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" points="${points}"/></svg>`;
}

function renderMonth(days, year, entries) {
  const prefix = year + "-" + pad2(month + 1) + "-";
  const dates = Object.keys(days)
    .filter(
      (date) => date.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}$/.test(date),
    )
    .sort();
  if (!dates.includes(selectedDay)) selectedDay = dates.at(-1);
  const start = new Date(year, month, 1).getDay();
  const count = new Date(year, month + 1, 0).getDate();
  const today = isoDate();
  let grid = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Week"]
    .map((name) => `<span class="weekday">${name}</span>`)
    .join("");
  let total = 0,
    trades = 0,
    wins = 0;
  for (let first = 1 - start; first <= count; first += 7) {
    let weekly = 0,
      size = 0;
    for (let i = first; i < first + 7; i++) {
      if (i < 1 || i > count) {
        grid += "<span class='outside'></span>";
        continue;
      }
      const date = isoDate(new Date(year, month, i));
      const day = days[date];
      const number = `<span class="${date === today ? "today" : ""}">${i}</span>`;
      if (!day) {
        grid +=
          date <= today
            ? `<button class="empty-date" data-new-date="${date}" aria-label="Add trade on ${date}">${number}</button>`
            : `<div>${number}</div>`;
        continue;
      }
      weekly += day.pnl;
      size += day.trades;
      wins += day.wins;
      grid += `<button aria-pressed="${date === selectedDay}" data-date="${date}" class="${day.pnl ? posNeg(day.pnl) : "flat"}" aria-label="${date}, ${money(day.pnl)}, ${plural(day.trades, "trade")}">${number}<b><span class="full-value">${money(day.pnl)}</span><span class="short-value">${compactDay(day.pnl)}</span></b><small>${plural(day.trades, "trade")}</small></button>`;
    }
    total += weekly;
    trades += size;
    grid += `<div class="week">${size ? `<b class="${posNeg(weekly)}">${money(weekly)}</b><small>${plural(size, "trade")}</small>` : "—"}</div>`;
  }
  $("month").innerHTML =
    performancePanel(entries.filter((t) => t.date?.startsWith(prefix))) +
    `<div class="panel"><div class="month-total"><div><h2>Monthly P&amp;L</h2>${plural(trades, "trade")}${trades ? " · " + Math.round((100 * wins) / trades) + "% win rate" : ""}</div>${dailyCurve(days, dates)}<strong class="${total ? posNeg(total) : ""}">${money(total, { sign: total > 0 })}</strong></div><div class="${selectedDay ? "daily-layout" : ""}"><div class="calendar-grid">${grid}</div>${selectedDay ? '<aside aria-live="polite" class="day-recap">' + dayRecap(selectedDay, days, dates) + "</aside>" : ""}</div></div>`;
}

export function renderHeatmap() {
  const year = state.heatmapYear;
  $("heatmap-year-label").textContent = year;
  const trades = visibleTrades(),
    days = dailyTotals(trades, year),
    hasDays = Object.keys(days).length > 0;
  if (month === undefined) {
    const last = Object.keys(days).sort().pop();
    month = last ? Number(last.slice(5, 7)) - 1 : new Date().getMonth();
  }
  $("annual").hidden = !annual;
  $("month").hidden = annual;
  $("period-toggle").textContent = annual ? "Month" : "Year";
  if (!annual) {
    $("heatmap-year-label").textContent = MONTH_NAMES[month] + " " + year;
    return renderMonth(days, year, trades);
  }
  $("heatmap-empty").hidden = hasDays;
  $("heatmap-empty").textContent = trades.length
    ? `No trades in ${year}.`
    : "Log some trades to see the heatmap.";
  if (!hasDays) {
    $("heatmap-grid").innerHTML = "";
    $("heatmap-monthly-summary").innerHTML = "";
    return;
  }
  const firstDate = trades.reduce(
      (min, trade) =>
        trade.date && (!min || trade.date < min) ? trade.date : min,
      "",
    ),
    now = new Date(),
    firstMonth = firstDate.startsWith(String(year))
      ? +firstDate.slice(5, 7) - 1
      : 0,
    lastDay = Object.keys(days).sort().pop(),
    lastMonth =
      year === now.getFullYear()
        ? Math.max(now.getMonth(), lastDay ? +lastDay.slice(5, 7) - 1 : 0)
        : 11,
    showMonth = (name, month) => month >= firstMonth && month <= lastMonth,
    maxAbs = Math.max(
      ...Object.values(days).map((day) => Math.abs(day.pnl)),
      1,
    );
  $("heatmap-grid").innerHTML = MONTH_NAMES.map((name, month) => {
    if (!showMonth(name, month)) {
      return "";
    }
    const lead = (new Date(year, month, 1).getDay() + 6) % 7,
      daysInMonth = new Date(year, month + 1, 0).getDate();
    let html = DAY_LETTERS.map(
      (letter) => `<span class="hm-dow" aria-hidden="true">${letter}</span>`,
    ).join("");
    html += '<span class="hm-cell empty"></span>'.repeat(lead);
    for (let d = 1; d <= daysInMonth; d++) {
      const date = `${year}-${pad2(month + 1)}-${pad2(d)}`,
        day = days[date];
      html += day
        ? `<button type="button" class="hm-cell" data-date="${date}" style="${cellStyle(day, maxAbs)}" title="${date}: ${plural(day.trades, "trade")}, ${money(day.pnl)}, ${day.wins}W ${day.trades - day.wins}L" aria-label="${date}: ${plural(day.trades, "trade")}, ${money(day.pnl)}"></button>`
        : '<span class="hm-cell none"></span>';
    }
    return `<div class="hm-month"><div class="hm-month-name">${name}</div><div class="hm-days">${html}</div></div>`;
  }).join("");
  let yearPnl = 0,
    yearTrades = 0,
    yearWins = 0;
  const rows = MONTH_NAMES.map((name, month) => {
      if (!showMonth(name, month)) {
        return "";
      }
      const prefix = `${year}-${pad2(month + 1)}`,
        monthTrades = trades.filter(
          (trade) => trade.date && trade.date.startsWith(prefix),
        );
      if (!monthTrades.length) {
        return `<tr><td>${name}</td><td colspan="5" class="dim center">—</td></tr>`;
      }
      const pnl = monthTrades.reduce((sum, trade) => sum + trade.netPnl, 0),
        wins = monthTrades.filter((trade) => trade.outcome === "W").length,
        winRate = Math.round((wins / monthTrades.length) * 100);
      yearPnl += pnl;
      yearTrades += monthTrades.length;
      yearWins += wins;
      const dayPnls = Object.entries(days)
          .filter(([date]) => date.startsWith(prefix))
          .map(([, day]) => day.pnl),
        best = Math.max(...dayPnls),
        worst = Math.min(...dayPnls);
      return `<tr><td>${name}</td><td class="num dim">${monthTrades.length}</td><td class="num ${winRate >= 50 ? "pos" : "neg"}">${winRate}%</td>
      <td class="num strong ${posNeg(pnl)}">${money(pnl)}</td>
      <td class="num ${posNeg(best)}">${money(best)}</td><td class="num ${posNeg(worst)}">${money(worst)}</td></tr>`;
    }).join(""),
    yearWinRate = yearTrades ? Math.round((yearWins / yearTrades) * 100) : 0;
  $("heatmap-monthly-summary").innerHTML = `
    <h2 class="section-label">Monthly summary</h2>
    <div class="table-scroll"><table class="month-table">
      <thead><tr><th>Month</th><th>Trades</th><th>Win rate</th><th>Net P&amp;L</th><th>Best day</th><th>Worst day</th></tr></thead>
      <tbody>${rows}
        <tr class="total-row"><td>Year total</td><td class="num dim">${yearTrades}</td><td class="num ${yearWinRate >= 50 ? "pos" : "neg"}">${yearWinRate}%</td>
        <td class="num strong big ${posNeg(yearPnl)}">${money(yearPnl)}</td><td colspan="2"></td></tr>
      </tbody></table></div>`;
}

export function setupHeatmap({ openDay, addDay }) {
  function shift(delta) {
    const d = new Date(state.heatmapYear, month + delta * (annual ? 12 : 1), 1);
    state.heatmapYear = d.getFullYear();
    month = d.getMonth();
    renderHeatmap();
  }
  $("heatmap-prev").onclick = () => shift(-1);
  $("heatmap-next").onclick = () => shift(1);
  $("period-toggle").onclick = () => {
    annual = !annual;
    renderHeatmap();
  };
  $("period-now").onclick = () => {
    annual = false;
    state.heatmapYear = new Date().getFullYear();
    month = new Date().getMonth();
    renderHeatmap();
  };
  $("month").onclick = (e) => {
    const empty = e.target.closest("[data-new-date]");
    if (empty) return addDay(empty.dataset.newDate);
    const cell = e.target.closest("[data-date]");
    const review = e.target.closest("[data-review]");
    if (review) return openDay(review.dataset.review);
    if (cell) {
      if (selectedDay === cell.dataset.date) return openDay(selectedDay);
      selectedDay = cell.dataset.date;
      renderHeatmap();
      $("month")
        .querySelector("[aria-pressed=true]")
        ?.focus({ preventScroll: true });
      if (window.innerWidth < 1000)
        $("month")
          .querySelector(".day-recap")
          ?.scrollIntoView({ block: "nearest" });
    }
  };
  $("heatmap-grid").addEventListener("click", (event) => {
    const cell = event.target.closest(".hm-cell[data-date]");
    if (cell) {
      openDay(cell.dataset.date);
    }
  });
}
