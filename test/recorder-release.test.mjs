import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {FIRM_PRESETS} from "../src/app/presets.js";
import {recorderStore, recorderUpdate, publishedRecorder} from "../src/app/recorder-release.js";

test("Recorder offers only published upgrades and compares numeric components",()=>{
  assert.equal(recorderUpdate("0.9.99"),true);
  for(const version of ["",publishedRecorder,publishedRecorder+".1","1.0","invalid"])
    assert.equal(recorderUpdate(version),false);
});

test("landing page and FAQ metadata reflect the journal and Recorder listing",()=>{
  const html=readFileSync("index.html","utf8");
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])["@graph"];
  const faq=graph.find(item=>item["@type"]==="FAQPage").mainEntity;
  const count="selected plans from "+FIRM_PRESETS.length+" firms";
  assert.ok(faq.some(q=>q.acceptedAnswer.text.includes(count)));
  const page=html.slice(html.indexOf("<main"));
  assert.ok(page.includes(count));
  assert.ok(page.includes(recorderStore));
  assert.ok(page.includes('id="recorder"'));
  assert.ok(faq.some(q=>q.name.includes("Recorder") && page.includes(q.acceptedAnswer.text)));
});
