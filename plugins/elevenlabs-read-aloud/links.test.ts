import assert from "node:assert/strict";
import { test } from "node:test";
import { LINK_LIST, LINKS } from "./links.ts";

test("every link is an https address on ElevenLabs or GitHub", () => {
  for (const href of Object.values(LINKS)) {
    assert.match(href, /^https:\/\/(elevenlabs\.io|github\.com)\//);
  }
});

test("the links section lists each address once", () => {
  const hrefs = LINK_LIST.map(([, href]) => href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  for (const href of hrefs) assert.ok(Object.values(LINKS).includes(href as never));
});
