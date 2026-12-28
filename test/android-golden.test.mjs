// The Android app's rule engine (android/core) is checked against files made from this website's engine.
// If this fails, the engine or the plan library changed: run `npm run android:golden` and commit the new files,
// and the Android CI job then shows whether the Kotlin port still matches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIRM_PRESETS } from "../src/app/presets.js";
import { buildGolden, PRESETS_FILE, GOLDEN_FILE } from "../scripts/android-golden.mjs";

test("Android plan library matches the website's", () => {
  assert.deepEqual(JSON.parse(readFileSync(PRESETS_FILE, "utf8")), JSON.parse(JSON.stringify(FIRM_PRESETS)));
});

test("Android golden file matches the website's engine", t => {
  // The checked-in English fixture uses US date order regardless of the developer's locale.
  const DateTime = Intl.DateTimeFormat;
  t.mock.method(Intl, "DateTimeFormat", function(locale, opts) {
    return new DateTime(locale ?? "en-US", opts);
  });
  assert.deepEqual(JSON.parse(JSON.stringify(buildGolden())), JSON.parse(readFileSync(GOLDEN_FILE, "utf8")));
});
