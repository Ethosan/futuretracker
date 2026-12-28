import { parseCsv } from "../csv.js";

const minute = 60_000;
const timestamp = value => /T\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/i.test(value) ? Date.parse(value) : NaN;

export function fillWindow(trade) {
  const start = timestamp(trade.entryAt);
  const end = timestamp(trade.exitAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return [start, end].map(t => Math.floor(t / minute) * minute);
}

// Accept one instrument per file. Never infer an expiry from a continuous future.
export function readBars(csv, symbol, endStamped = false) {
  const [header, ...rows] = typeof csv === "string" ? parseCsv(csv) : csv;
  const names = (header || []).map(x => x.trim().toUpperCase());
  const indices = [["TIME","TIMESTAMP","DATE-TIME","DATETIME","DATE"], ["OPEN","OPEN_PRC"],
    ["HIGH","HIGH_1"], ["LOW","LOW_1"], ["CLOSE","TRDPRC_1"]]
    .map(options => names.findIndex(x => options.includes(x)));
  if (indices.includes(-1)) throw Error("Use a CSV with timestamp, open, high, low and close columns.");
  const ticker = names.indexOf("SYMBOL"), ric = names.indexOf("RIC");
  const expiry = names.indexOf("CONTRACT"), origin = names.indexOf("SOURCE");
  const byTime = new Map();
  let source = ric >= 0 ? "Workspace CSV" : "CSV";
  let contract;
  for (const row of rows) {
    if (!row.some(s => s.trim())) continue;
    if (ticker >= 0 && row[ticker]?.trim().toUpperCase() !== symbol.toUpperCase())
      throw Error("Choose a file for " + symbol + " only.");
    if (origin >= 0) {
      const value = row[origin]?.trim();
      if (!value || (byTime.size && value !== source)) throw Error("Use one data source per file.");
      source = value;
    }
    if (expiry >= 0) {
      const value = row[expiry]?.trim().toUpperCase();
      if (!value || (contract && value !== contract)) throw Error("Use one contract per file.");
      contract = value;
    }
    if (ric >= 0) {
      const id = row[ric]?.trim();
      if (!id || (contract && contract !== id)) throw Error("Use one contract per file.");
      contract = id;
    }
    const [date, ...prices] = indices.map(i => row[i]?.trim() || "");
    const time = timestamp(date.replace(" ", "T")) - (endStamped ? minute : 0);
    if (!Number.isFinite(time) || time % minute) throw Error("Use whole-minute ISO timestamps with Z or an offset.");
    if (!prices.every(p => /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(p)))
      throw Error("Check the OHLC prices at " + date + ".");
    const [o,h,l,c] = prices.map(Number);
    if (!prices.every(p => p && Number.isFinite(Number(p))) || h < Math.max(o,c) || l > Math.min(o,c))
      throw Error("Check the OHLC prices at " + date + ".");
    if (["MNQ","NQ","ES","MES"].includes(symbol) && [o,h,l,c].some(v => !Number.isInteger(4*v)))
      throw Error("Prices must align with quarter-point ticks.");
    if (byTime.has(time)) throw Error("Duplicate timestamp at " + date + ".");
    byTime.set(time, { time, o, h, l, c });
  }
  if (!byTime.size) throw Error("No candle rows found.");
  return { byTime, contract, source, exact: expiry >= 0 };
}

export function barKey(journal, trade, source) {
  return "bars:v2:" + JSON.stringify([journal, trade._acc?.id || trade.account, trade.date,
    trade.instrument, trade.contract || trade.id, source]);

}

export function chartFor(trade, data) {
  const window = fillWindow(trade);
  if (!window) throw Error("Save both fill times in Edit first.");
  const [start, end] = window;
  const { byTime, contract, source } = data;
  if ((data.exact || (trade.contract && contract)) && contract !== trade.contract) throw Error("Save the matching contract and expiry in Edit first.");
  if (trade.legs?.entry?.length > 1 || trade.legs?.exit?.length > 1)
    throw Error("Split fills need individual timestamps. Showing statistics only.");
  if (source === "LSE-CME" && (!data.exact || !/^M?NQ[HMUZ]\d$/.test(contract)))
    throw Error("Missing exact CME contract.");
  for (const [time, side] of [[start, "entry"], [end, "exit"]]) {
    const bar = byTime.get(time);
    if (!bar) throw Error("Missing " + side + " minute · " + new Date(time).toISOString().slice(0,16) + " UTC.");
    const price = Number(trade[side]);
    if (!price || price < bar.l || price > bar.h)
      throw Error("The " + side + " price is outside its candle. Check the contract, time and bar labels.");
  }
  // Aggregate only recorded minutes. Empty buckets occupy their real time slots.
  const step = Math.ceil(((end - start) / minute + 1) / 36) * minute;
  const first = Math.floor(start / step) * step - 10 * step;
  const last = Math.floor(end / step) * step + 10 * step;
  const slots = Array.from({length: (last - first) / step + 1}, () => null);
  for (const bar of [...byTime.values()].sort((a,b) => a.time - b.time)) {
    const i = Math.floor((bar.time - first) / step);
    if (i < 0 || i >= slots.length) continue;
    const group = slots[i];
    if (!group) slots[i] = { ...bar };
    else {
      group.h = Math.max(group.h, bar.h);
      group.l = Math.min(group.l, bar.l);
      group.c = bar.c;
    }
  }
  const entry = Math.floor((start - first) / step), exit = Math.floor((end - first) / step);
  const left = slots.findIndex(Boolean);
  return { bars: slots.slice(left, slots.findLastIndex(Boolean) + 1), entry: entry - left, exit: exit - left,
    minutes: step / minute, contract, source, coverage: [slots[left].time, slots.findLast(Boolean).time],
    entryOffset: (timestamp(trade.entryAt) - first) / step - entry - .5,
    exitOffset: (timestamp(trade.exitAt) - first) / step - exit - .5 };
}

// Only journal review supplies a viewport. Card exports always keep the full chart.
export function reviewWindow(length, zoom, center) {
  const count = Math.min(length, Math.max(5, Math.ceil(length / zoom)));
  return { count, first: Math.max(0, Math.min(length - count, center - count / 2)) };
}

export function drawChart(c, chart, facts, x, y, w, h, view = {}) {
  const { bars, entry, exit } = chart;
  const recorded = bars.filter(Boolean);
  const { count = bars.length, first = 0, levels = [] } = view;
  const high = Math.max(...recorded.map(b => b.h), ...levels);
  const low = Math.min(...recorded.map(b => b.l), ...levels);
  const px = i => x + (i + .5 - first) * w / count;
  const py = price => y + h * (high === low ? .5 : (high - price) / (high - low));
  const size = Math.min(20, w / count * .67);
  c.save();
  c.fillStyle = "rgba(4,11,23,.52)";
  c.beginPath();
  c.roundRect(x - 16, y - 45, w + 32, h + 90, 18);
  c.fill();
  c.save();
  c.beginPath();
  c.rect(x, y - 2, w, h + 4);
  c.clip();
  const start = px(entry + (chart.entryOffset || 0));
  const end = view.replay && exit >= bars.length ? px(bars.length - .5) : px(exit + (chart.exitOffset || 0));
  for (const level of levels) {
    const win = (level > facts.entry) === (view.direction === "Long");
    c.fillStyle = win ? "#46ffbf33" : "#ff748733";
    c.fillRect(start, py(facts.entry), end - start, py(level) - py(facts.entry));
    c.fillStyle = win ? "#46ffbf" : "#ff7487";
    c.fillRect(start, py(level), end - start, 2);
  }
  bars.forEach((b,i) => {
    if (!b) return;
    c.fillStyle = b.c >= b.o ? "#46ffbf" : "#ff7487";
    c.fillRect(px(i) - 1.3, py(b.h), 2.6, Math.max(2, py(b.l) - py(b.h)));
    c.fillRect(px(i) - size / 2, py(Math.max(b.o,b.c)), size, Math.max(3, Math.abs(py(b.o) - py(b.c))));
  });
  c.restore();
  if (view.marks !== false) for (const [i,price,side] of [[entry,facts.entry,"Entry"],[exit,facts.exit,"Exit"]]) {
    if (i < 0 || i >= bars.length) continue;
    const shift = (side === "Entry" ? chart.entryOffset : chart.exitOffset) || 0;
    const mark = px(i + shift);
    if (mark < x || mark > x + w) continue;
    const top = (side === "Entry") === (view.replay ? view.direction === "Short" : facts.entry > facts.exit);
    const edge = top ? y - 21 : y + h + 23;
    c.strokeStyle = "#fff";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(mark, edge + (top ? 14 : -14));
    c.lineTo(mark, py(price));
    c.stroke();
    c.beginPath();
    c.arc(mark, py(price), 6, 0, 2 * Math.PI);
    c.fillStyle = "#0c1e30";
    c.fill();
    c.stroke();
    c.fillStyle = "#fff";
    c.font = h > 300 ? "bold 36px Arial" : "bold 26px Arial";
    c.textAlign = "center";
    c.fillText(side, Math.max(x + 45, Math.min(x + w - 45, mark)), edge);
  }
  c.restore();
}
