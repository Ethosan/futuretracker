import { test } from "node:test";
import assert from "node:assert/strict";
import { barKey, chartFor, fillWindow, readBars, drawChart, reviewWindow } from "../src/app/candles.js";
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

test("cache separates journal, account, date, provider and expiry", () => {
  const t = {...trade, account:"A", contract:"MNQZ6", date:"2026-09-18"};
  const key = barKey("local",t,"CSV");
  for (const diff of [{account:"B"},{date:"2026-09-19"},{contract:"MNQU6"}])
    assert.notEqual(key, barKey("local",{...t,...diff},"CSV"));
  assert.notEqual(key,barKey("other",t,"CSV"));
  assert.notEqual(key,barKey("local",t,"LSE-CME"));
});

test("explicit contract files reject wrong expiries, mixed providers and fractional ticks", () => {
  const csv = file.replace("RIC","Contract,Source").replaceAll("MNQZ6","MNQZ6,Fixture");
  const input = readBars(csv,"MNQ");
  assert.throws(()=>chartFor({...trade,contract:"MNQU6"},input),/contract/);
  const chart = chartFor({...trade,contract:"MNQZ6"},input);
  assert.equal(chart.source,"Fixture");
  assert.equal(chart.entryOffset,-.25);
  assert.throws(()=>readBars(csv.replace("Fixture","Other"),"MNQ"),/source/);
  assert.throws(()=>readBars(csv.replace("125","125.1"),"MNQ"),/tick/);
});

test("DST fold preserves distinct UTC fill minutes", () => {
  const [a,b] = fillWindow({entryAt:"2026-11-01T01:15:10-05:00",exitAt:"2026-11-01T01:15:30-06:00"});
  assert.equal(b-a,3600000);
});

test("journal pan limits keep exact executions offscreen instead of pinning them to an edge", () => {
  assert.deepEqual(reviewWindow(20,2,-10), {first:0,count:10});
  assert.deepEqual(reviewWindow(20,2,30), {first:10,count:10});
  assert.deepEqual(reviewWindow(3,4,0), {first:0,count:3});
  const marks = [];
  const ctx = new Proxy({ arc:x=>marks.push(x) },{get:(t,k)=>t[k] ?? (()=>{})});
  const chart = { bars:Array(20).fill({h:130,l:110,o:115,c:117}),entry:1,entryOffset:.25,exit:18,exitOffset:-.25 };
  drawChart(ctx,chart,trade,0,0,100,100,{first:10,count:10});
  assert.deepEqual(marks,[82.5]);
  drawChart(ctx,chart,trade,0,0,100,100,{first:0,count:10,marks:false,levels:[115,130]});
  assert.deepEqual(marks,[82.5]);
  drawChart(ctx,chart,trade,0,0,100,100);
  assert.deepEqual(marks,[82.5,8.75,91.25]);
});

import { timeline, replayFrame, observedMoves } from "../src/app/replay.js";

test("replay reveals only completed slots through the selected minute, including empty slots",()=>{
  const track=timeline(trade,data);
  assert.equal(track.missing,1);
  const frame=replayFrame(track,1);
  assert.equal(frame.current,null);
  assert.equal(frame.time,Date.parse("2026-09-19T04:00:00Z"));
  assert.deepEqual(frame.bars,[data.byTime.get(track.first),null]);
  const labels=[];
  const ctx=new Proxy({fillText:t=>labels.push(t)},{get:(obj,key)=>obj[key]??(()=>{})});
  drawChart(ctx,frame,trade,0,0,500,250,{count:12,replay:true,direction:"Long"});
  assert.deepEqual(labels,["Entry"]);
  assert.equal(replayFrame(track,track.exit).current.c,126);
});

test("minute replay never aggregates long holds or fills missing minutes",()=>{
  const long={...trade,exitAt:"2026-09-19T05:01:00Z"};
  const input=readBars(file+"\n2026-09-19T05:01:00Z,125,127,124,126,MNQ,MNQZ6","MNQ");
  const track=timeline(long,input);
  const frame=replayFrame(track,track.exit);
  assert.equal(frame.minutes,1);
  assert.equal(frame.bars.length,36);
  assert.equal(frame.bars.filter(Boolean).length,1);
  assert.equal(frame.exit,35);
  assert.ok(frame.entry<0);
  assert.equal(frame.current.c,126);
});

test("replay keeps actual second offsets for fills in the same candle",()=>{
  const track=timeline({...trade,exitAt:"2026-09-19T03:59:45Z"},data);
  const frame=replayFrame(track,0);
  assert.equal(frame.entry,frame.exit);
  assert.equal(frame.entryOffset,-.25);
  assert.equal(frame.exitOffset,.25);
});

test("excursions exclude fill-candle extremes and respect short direction",()=>{
  const track=timeline(trade,data);
  assert.deepEqual(observedMoves(trade,track),{best:6,worst:0,close:6,count:0,missing:1});
  const bars=readBars(file+"\n2026-09-19T04:00:00Z,120,130,118,122,MNQ,MNQZ6","MNQ");
  const complete=timeline(trade,bars);
  assert.deepEqual(observedMoves({...trade,dir:"Short"},complete),{best:2,worst:-10,close:-6,count:1,missing:0});
  assert.deepEqual(observedMoves(trade,complete),{best:10,worst:-2,close:6,count:1,missing:0});
});
