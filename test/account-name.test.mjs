import test from "node:test";
import assert from "node:assert/strict";
import { nameParts } from "../src/app/model.js";

test("an account's title splits into firm and account", () => {
  assert.deepEqual(nameParts({ firmName: "Tradeify", size: 100000, planName: "Select" }), { firm: "Tradeify", name: "100K Select" });
  assert.deepEqual(nameParts({ firmName: "Tradeify", size: 50000, nickname: "Main one" }), { firm: "Tradeify", name: "Main one" });
  assert.deepEqual(nameParts({ firmName: "Tradeify" }), { firm: "", name: "Tradeify" });
  assert.deepEqual(nameParts({ label: "Sim101" }), { firm: "", name: "Sim101" });
});
