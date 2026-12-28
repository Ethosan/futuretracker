import { fillWindow, drawChart } from "./candles.js";

const minute = 60000;
const utc = time => new Date(time).toISOString().slice(0,16).replace("T"," ") + " UTC";

// Only called after chartFor has checked the contract and both fill prices.
// Replay reads individual minutes even when the export groups longer holds.
export function timeline(trade, data) {
  const [entry, exit] = fillWindow(trade);
  let first = entry, last = exit, recorded = 0;
  for (const time of data.byTime.keys()) {
    if (time < entry - 10 * minute || time > exit + 10 * minute) continue;
    first = Math.min(first,time);
    last = Math.max(last,time);
    recorded++;
  }
  const index = time => (time - first) / minute;
  return { byTime:data.byTime, first, end:index(last), entry:index(entry), exit:index(exit),
    missing:index(last)+1-recorded,
    entryOffset:(Date.parse(trade.entryAt)-entry)/minute-.5,
    exitOffset:(Date.parse(trade.exitAt)-exit)/minute-.5 };
}

// OHLC for a fill minute can include prices before entry or after exit.
// Use the two known fills and only fully enclosed minutes. Missing bars
// make these observations lower bounds, never estimates of the true extremes.
export function observedMoves(trade, track) {
  const sign = trade.dir === "Short" ? -1 : 1;
  const entry = Number(trade.entry);
  const close = sign * (Number(trade.exit) - entry);
  let best = Math.max(0, close), worst = Math.min(0, close), count = 0;
  const start = track.first + track.entry * minute;
  const end = track.first + track.exit * minute;
  for (const [time, bar] of track.byTime) {
    if (time <= start || time >= end) continue;
    best = Math.max(best, sign * ((sign > 0 ? bar.h : bar.l) - entry));
    worst = Math.min(worst, sign * ((sign > 0 ? bar.l : bar.h) - entry));
    count++;
  }
  return { best, worst, close, count, missing: Math.max(0, track.exit - track.entry - 1 - count) };
}

const points = n => (n > 0 ? "+" : "") + Number(n.toFixed(8)).toLocaleString("en-US",{maximumFractionDigits:8});

export function replayFrame(track, cursor) {
  const at = Math.max(0,Math.min(track.end,Math.floor(cursor)));
  const start = Math.max(0,at-35);
  const time = track.first + at * minute;
  const bars = Array.from({length:at-start+1},(_,i) =>
    track.byTime.get(track.first+(start+i)*minute) || null);
  return { bars, time, current:bars.at(-1), entry:track.entry-start, exit:track.exit-start,
    entryOffset:track.entryOffset, exitOffset:track.exitOffset, minutes:1 };
}

export const controls = `
  <div class="minute-player" data-player>
    <div class="minute-heading"><strong data-phase>Replay</strong><span data-clock></span></div>
    <input type="range" min="0" step="1" data-cursor aria-label="Replay minute">
    <div class="minute-controls">
      <button type="button" data-prev aria-label="Previous minute">−1m</button>
      <button type="button" data-play>Replay</button>
      <button type="button" data-next aria-label="Next minute">+1m</button>
      <button type="button" data-speed aria-label="Playback speed">1×</button>
    </div>
    <div class="minute-jumps">
      <button type="button" data-entry>Entry</button>
      <button type="button" data-exit>Exit</button>
      <button type="button" data-full>Overview</button>
    </div>
    <div data-prices></div>
    <div data-moves hidden>
      <div class="minute-grid">
        <span>Favorable<b data-best></b></span>
        <span>Adverse<b data-worst></b></span>
        <span>At exit<b data-close-points></b></span>
      </div>
      <div data-sample></div>
    </div>
  </div>`;

export function replayPlayer(detail, canvas, trade, facts, overview) {
  const root = detail.querySelector("[data-player]");
  const get = name => root.querySelector("[data-"+name+"]");
  const slider = get("cursor");
  let track, cursor = null, timer, speed = 1;
  function pause() {
    clearInterval(timer);
    timer = null;
    get("play").textContent = cursor === null || cursor === track?.end ? "Replay" : "Play";
  }
  function render(levels, marks) {
    if (!track) return false;
    const full = cursor === null;
    const at = full ? track.end : cursor;
    get("moves").hidden = !full;
    slider.value = at;
    slider.disabled = !track.end;
    get("prev").disabled = at === 0;
    get("next").disabled = at === track.end;
    get("full").disabled = full;
    get("play").disabled = !track.end;
    get("speed").disabled = !track.end;
    get("phase").textContent = full ? "1m replay" : at < track.entry ? "Before entry" :
      at === track.entry && at === track.exit ? "Both fills" : at === track.entry ? "Entry" :
      at < track.exit ? "In trade" : at === track.exit ? "Exit" : "After exit";
    const frame = replayFrame(track,at);
    const bar = frame.current;
    slider.setAttribute("aria-valuetext",utc(frame.time)+(bar?"":" · Missing minute"));
    get("clock").textContent = full ? (track.end+1-track.missing)+" bars"+(track.missing?" · "+track.missing+" missing":"") : utc(frame.time);
    get("prices").textContent = full ? (track.end ? "One completed candle per step. Gaps stay blank." : "One candle covers both fills. Intraminute prices unavailable.") :
      bar ? ["O "+bar.o,"H "+bar.h,"L "+bar.l,"C "+bar.c].join("   ") : "No candle recorded for this minute.";
    if (!full) {
      const moves=[];
      if(at===track.entry) moves.push("Entry "+trade.entry+" at "+new Date(trade.entryAt).toISOString().slice(11,19));
      if(at===track.exit) moves.push("Exit "+trade.exit+" at "+new Date(trade.exitAt).toISOString().slice(11,19));
      if(moves.length) get("prices").textContent+="\n"+moves.join(" · ");
    }
    if (full) return false;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle="#071220";
    ctx.fillRect(0,0,1000,510);
    if (frame.bars.some(Boolean)) {
      drawChart(ctx,frame,facts,70,70,860,370,{
        count:Math.max(12,frame.bars.length), first:0, marks, direction:trade.dir,
        levels:at >= track.entry ? levels : [], replay:true
      });
    }
    return true;
  }
  function seek(index) {
    cursor = index === null ? null : Math.max(0,Math.min(track.end,index));
    pause();
    overview();
  }
  function play() {
    if (timer) return pause();
    if (cursor === null || cursor >= track.end) seek(0);
    get("play").textContent="Pause";
    timer=setInterval(()=>{
      if (!detail.isConnected || !detail.open || document.hidden || canvas.hidden) return pause();
      cursor++;
      if (cursor >= track.end) pause();
      overview();
    },1000/speed);
  }
  get("play").onclick=play;
  get("prev").onclick=()=>seek((cursor ?? track.end)-1);
  get("next").onclick=()=>seek((cursor ?? 0)+1);
  get("full").onclick=()=>seek(null);
  get("entry").onclick=()=>seek(track.entry);
  get("exit").onclick=()=>seek(track.exit);
  slider.oninput=()=>seek(Number(slider.value));
  get("speed").onclick=()=>{
    speed=speed===4?1:speed*2;
    get("speed").textContent=speed+"×";
    if(timer){pause();play()}
  };
  detail.addEventListener("close",pause);
  return {render, reset(data) {
    track = data ? timeline(trade,data) : null;
    cursor = null;
    root.hidden = !track;
    if (track) {
      slider.max=track.end;
      const moves=observedMoves(trade,track);
      get("best").textContent=points(moves.best);
      get("worst").textContent=points(moves.worst);
      get("close-points").textContent=points(moves.close);
      get("sample").textContent=moves.count
        ? "Observed points from both fills and "+moves.count+" full minute"+(moves.count===1?"":"s")+" between them. Fill-minute highs and lows excluded."
        : "Points from fill prices only. No complete candles between fills.";
      if(moves.missing) get("sample").textContent+=" Missing "+moves.missing+" min. Extremes may be larger.";
    }
    pause();
  }};
}
