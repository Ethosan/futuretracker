import test from "node:test";
import assert from "node:assert/strict";
import {entryDefaults} from "../src/trade.js";

test("repeat entries keep size only on the same account and never copy a direction or fill",()=>{
  const recent = {account:"A", instrument:"MNQ", contracts:3,dir:"Long",entry:20200};
  const trades = [recent,{account:"B", instrument:"MES", contracts:7}];
  const reusable = {account:"A", instrument:"MNQ", contracts:3};
  assert.deepEqual(entryDefaults("all",recent,trades),reusable);
  assert.deepEqual(entryDefaults("A",recent,trades),reusable);
  assert.deepEqual(entryDefaults("B",recent,trades),{account:"B",instrument:"MES",contracts:1});
  assert.deepEqual(entryDefaults("all",null,trades),{account:"",instrument:"",contracts:1});
});
