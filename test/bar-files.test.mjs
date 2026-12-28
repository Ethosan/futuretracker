import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectBars, platformBars } from "../src/app/bar-files.js";
import { chartFor } from "../src/app/candles.js";

const trade = { instrument:"MNQ", contract:"MNQH7", entryAt:"2026-12-28T16:06:01Z",
  exitAt:"2026-12-28T16:06:59Z", entry:100, exit:101 };
const ts = Date.parse("2026-12-28T16:06:00Z");
const parse = (text,options) => platformBars(inspectBars(text),trade,options);
const check = data => assert.equal(chartFor(trade,data).bars[0].time,ts);

test("Tradovate chart event, one chart and explicit expiry confirmation",()=>{
  const bar = { timestamp:new Date(ts).toISOString(),open:100,high:102,low:98,close:101 };
  const input = JSON.stringify({e:"chart",d:{charts:[{id:1,bars:[bar]}]}});
  assert.throws(()=>parse(input),/expiry/);
  const data = parse(input,{confirmed:true});
  assert.equal(data.source,"Tradovate");
  assert.equal(data.exact,false);
  check(data);
  assert.throws(()=>parse('{"charts":[{},{}]}'),/one chart/);
});

test("NinjaTrader minute TXT is UTC and end-stamped",()=>{
  check(parse("20261228 160700;100;102;99;101;511",{confirmed:true}));
});

test("TradingView Unix times and qualified exact contract symbols",()=>{
  for (const time of [ts/1000,ts]) check(parse("time,open,high,low,close,ticker\n"+time+",100,102,98,101,CME_MINI:MNQH7"));
  assert.throws(()=>parse("time,o,h,l,c,ticker\n"+ts+",100,102,98,101,MNQ1!",{confirmed:true}), /Continuous/);
});

test("Databento raw symbol CSV supports nanoseconds and decimal prices",()=>{
  const csv = "ts_event,instrument_id,open,high,low,close,symbol\n"+ts+"000000,1,100,102,98,101,MNQH7";
  const data = parse(csv);
  check(data);
  assert.equal(data.source,"Databento");
  assert.throws(()=>parse(csv.replace("MNQH7","MNQZ6")), /exact/);
  assert.throws(()=>parse(csv.replace(",100,",",100000000000,")), /decimal/);
});

test("manual columns and split local date/time require explicit UTC offset",()=>{
  const file = inspectBars("date|time|first|high|low|last|contract\n12/28/2026|10:06|100|102|98|101|MNQH7");
  file.map.open = 2;
  assert.throws(()=>platformBars(file,trade),/offset/);
  check(platformBars(file,trade,{offset:"-06:00"}));
  file.map.close = 2;
  assert.throws(()=>platformBars(file,trade),/different column/);
});

test("tab-separated LSE contracts retain private source, reports fail closed",()=>{
  const csv = "Timestamp\tSymbol\tContract\tSource\tOpen\tHigh\tLow\tClose\n2026-12-28T16:06:00Z\tMNQ\tMNQH7\tLSE-CME\t100\t102\t98\t101";
  const data = parse(csv,{platform:"Other"});
  assert.equal(data.source,"LSE-CME");
  check(data);
  assert.throws(()=>parse(csv,{end:true}), /minute starts/);
  assert.throws(()=>parse("Time,Symbol,Fill Price,Volume,Fee\n1,MNQ,100,2,4"), /trade report/);
});
