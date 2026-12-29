import test from "node:test";
import assert from "node:assert/strict";
import { preferences, profile, reply, topicFor } from "../src/app/mentor.js";

test("mentor preferences accept only named choices", () => {
  assert.deepEqual(preferences({ tone: "direct", focus: "constructor" }), { tone: "direct", focus: "growth" });
  assert.equal(topicFor("How close is the floor?"), "risk");
  assert.equal(topicFor("What do I buy?"), null);
});

test("rolling session comparison moves with history and excludes paper and reconciliation", () => {
  const days = Array.from({length: 11}, (_, i) => ({date: "2026-01-" + String(i+1).padStart(2, "0")}));
  const trades = [...days, days[0], ...days.slice(6), {...days[8], _bt:true}, {...days[9], excludeFromStats:true}];
  const p = profile(trades.reverse());
  assert.match(reply("growth",p,null,"direct"), /2.0 trades.*1.0/);
  assert.match(reply("growth",profile(days.slice(0,4)),null,"warm"), /4 logged sessions/);
});

test("missing stops and unknown instruments cannot invent R", () => {
  const t = {date:"2026-12-01", instrument:"MNQ", entry:100.125, stop:99.125, contracts:2, netPnl:8};
  const p = profile([t,{...t,stop:""},{...t,instrument:"?"}]);
  assert.deepEqual(p.multiples,[2]);
  assert.match(reply("reward",p,null,"curious"), /2.00R.*1 of 3.*\?/);
});

test("account summaries handle missing results, drawdown and funding stages", () => {
  const p = profile([]);
  const m = {phase:"funded", rules:{winningDayMin:150}, minDays:5, winDays:2, room:0};
  assert.match(reply("days",p,m,"direct"),/2 of 5.*150/);
  assert.match(reply("risk",p,m,"direct"),/at or below/);
  assert.match(reply("payout",p,{...m,missingPnl:true},"direct"),/missing/);
  assert.match(reply("days",p,{...m,phase:"eval"},"direct"),/funded account/);
});
