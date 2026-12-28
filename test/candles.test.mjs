import { test } from "node:test";
import assert from "node:assert/strict";
import { chartFor, fillWindow, readBars } from "../src/app/candles.js";
import { historyQuery } from "../src/app/sheets/card-chart.js";

const trade = { instrument:"MNQ", entryAt:"2026-09-18T23:59:15-04:00",
  exitAt:"2026-09-19T00:01:21-04:00", entry:120, exit:126 };
const file = `Timestamp,OPEN_PRC,HIGH_1,LOW_1,TRDPRC_1,Symbol,RIC
2026-09-19T04:01:00Z,125,127,124,126,MNQ,MNQZ6
2026-09-19T03:59:00Z,121,122,119,120,MNQ,MNQZ6`;
const data = readBars(file,"MNQ");

test("maps overnight executions across offsets and preserves missing minutes", () => {
  const chart = chartFor(trade,data);
  assert.equal(chart.entry,0);
  assert.equal(chart.exit,2);
  assert.equal(chart.bars[1],null);
  assert.equal(chart.contract,"MNQZ6");
  assert.equal(chart.bars[0].c,120);
  assert.match(historyQuery("MNQ",fillWindow(trade)),/03:49:00Z/);
});

test("timestamp convention is explicit and same-minute fills share a candle", () => {
  const at = "2026-09-19T03:58:55Z";
  const chart = chartFor({...trade, entryAt:at, exitAt:at, exit:121},readBars(file,"MNQ",true));
  assert.equal(chart.entry,chart.exit);
  assert.throws(()=>chartFor(trade,readBars(file,"MNQ",true)),/Missing/);
});

test("rejects wrong instruments, mixed contracts, malformed bars and mismatched fills", () => {
  assert.throws(()=>readBars(file,"NQ"),/NQ/);
  assert.throws(()=>readBars(file.replace("MNQZ6","MNQU6"),"MNQ"),/contract/);
  assert.throws(()=>readBars(file.replace("127","125"),"MNQ"),/OHLC/);
  assert.throws(()=>readBars(file.replace("00Z","00"),"MNQ"),/offset/);
  assert.throws(()=>chartFor({...trade,exit:150},data),/outside/);
  assert.equal(fillWindow({...trade,entryAt:""}),null);
});

test("long holds aggregate recorded OHLC in time order", () => {
  const long = {...trade,exitAt:"2026-09-19T05:01:00Z"};
  const csv = file + "\n2026-09-19T05:01:00Z,125,127,124,126,MNQ,MNQZ6\n2026-09-19T04:00:00Z,121,128,117,125,MNQ,MNQZ6";
  const chart = chartFor(long,readBars(csv,"MNQ"));
  assert.equal(chart.minutes,2);
  const {o,h,l,c} = chart.bars[1];
  assert.deepEqual([o,h,l,c],[121,128,117,126]);
});
