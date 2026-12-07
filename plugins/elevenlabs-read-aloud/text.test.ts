// Run: node --test plugins/elevenlabs-read-aloud/*.test.ts (Node 22.18+).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { speakableText, splitIntoChunks } from "./text.ts";

describe("speakableText", () => {
  it("drops code, link targets, URLs and markup", () => {
    const text = [
      "## Итог",
      "",
      "- **Готово**: смотри [PR 12](https://github.com/x/y/pull/12).",
      "- Запусти `just apply` _сейчас_.",
      "",
      "```bash",
      "echo secret",
      "```",
      "Mehr unter https://example.com/docs bitte.",
    ].join("\n");
    assert.equal(
      speakableText(text),
      "Итог\n\nГотово: смотри PR 12.\nЗапусти just apply сейчас.\n\nMehr unter bitte.",
    );
  });

  it("keeps snake_case words and arithmetic", () => {
    assert.equal(speakableText("set bb_ai_services to 2*3"), "set bb_ai_services to 2*3");
  });
});

describe("splitIntoChunks", () => {
  it("starts with a short piece and cuts at sentence ends", () => {
    const sentence = "Это одно предложение средней длины для проверки. ";
    const { chunks, truncated } = splitIntoChunks(sentence.repeat(60));
    assert.equal(truncated, false);
    assert.ok(chunks[0].length <= 300);
    assert.ok(chunks.slice(1).every((chunk) => chunk.length <= 1200));
    assert.ok(chunks.every((chunk) => chunk.endsWith(".")));
    assert.equal(chunks.join(" "), sentence.repeat(60).trim());
  });

  it("cuts long text and says so", () => {
    const { chunks, truncated } = splitIntoChunks("word ".repeat(3000), 1000);
    assert.equal(truncated, true);
    assert.ok(chunks.join(" ").length <= 1000);
  });

  it("returns nothing for empty text", () => {
    assert.deepEqual(splitIntoChunks("  "), { chunks: [], truncated: false });
  });
});
