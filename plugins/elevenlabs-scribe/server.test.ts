// Run: node --test plugins/elevenlabs-scribe/server.test.ts (Node 22.18+).
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import plugin, {
  API_KEY_ENV,
  MAX_AUDIO_BYTES,
  parseKeyterms,
  transcribeWithScribe,
  type ScribeOptions,
} from "./server.ts";

const OPTIONS: ScribeOptions = {
  apiKey: "test-key",
  endpoint: "https://api.elevenlabs.io",
  model: "scribe_v3",
  language: "",
  keyterms: [],
  noVerbatim: true,
};

function audio(type = "audio/webm;codecs=opus", name = ""): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type });
}

interface Captured {
  url: string;
  headers: Record<string, string>;
  form: FormData;
}

function fakeFetch(
  status: number,
  body: unknown,
  captured: Captured[] = [],
): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    captured.push({
      url,
      headers: init.headers as Record<string, string>,
      form: init.body as FormData,
    });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  }) as unknown as typeof fetch;
}

describe("parseKeyterms", () => {
  it("splits on lines and commas, trims and drops duplicates", () => {
    assert.deepEqual(parseKeyterms(" bb \nKubernetes, k8s\n\nbb"), [
      "bb",
      "Kubernetes",
      "k8s",
    ]);
  });

  it("drops terms ElevenLabs refuses", () => {
    assert.deepEqual(
      parseKeyterms(
        ["ok term", "one two three four five six", "x".repeat(51), "a<b"].join(
          "\n",
        ),
      ),
      ["ok term"],
    );
  });
});

describe("transcribeWithScribe", () => {
  it("posts the recording with the chosen options", async () => {
    const captured: Captured[] = [];
    const text = await transcribeWithScribe(
      audio(),
      { ...OPTIONS, language: "de", keyterms: ["Hermes", "bb"] },
      new AbortController().signal,
      fakeFetch(200, { text: "  Hallo Welt ", language_code: "deu" }, captured),
    );
    assert.equal(text, "Hallo Welt");
    const [call] = captured;
    assert.equal(call.url, "https://api.elevenlabs.io/v1/speech-to-text");
    assert.equal(call.headers["xi-api-key"], "test-key");
    assert.equal(call.form.get("model_id"), "scribe_v3");
    assert.equal(call.form.get("language_code"), "de");
    assert.equal(call.form.get("no_verbatim"), "true");
    assert.equal(call.form.get("tag_audio_events"), "false");
    assert.deepEqual(call.form.getAll("keyterms"), ["Hermes", "bb"]);
    const file = call.form.get("file") as File;
    assert.equal(file.name, "voice-input.webm");
  });

  it("leaves out the language for detection and names Safari audio m4a", async () => {
    const captured: Captured[] = [];
    await transcribeWithScribe(
      audio("audio/mp4"),
      { ...OPTIONS, noVerbatim: false },
      new AbortController().signal,
      fakeFetch(200, { text: "Привет" }, captured),
    );
    const [call] = captured;
    assert.equal(call.form.get("language_code"), null);
    assert.equal(call.form.get("no_verbatim"), null);
    assert.equal(call.form.getAll("keyterms").length, 0);
    assert.equal((call.form.get("file") as File).name, "voice-input.m4a");
  });

  it("explains a refused key without repeating it", async () => {
    await assert.rejects(
      transcribeWithScribe(
        audio(),
        OPTIONS,
        new AbortController().signal,
        fakeFetch(401, { detail: { status: "invalid_api_key" } }),
      ),
      (error: Error) =>
        error.message.includes("401") && !error.message.includes("test-key"),
    );
  });

  it("passes on validation messages", async () => {
    await assert.rejects(
      transcribeWithScribe(
        audio(),
        OPTIONS,
        new AbortController().signal,
        fakeFetch(422, { detail: [{ msg: "bad model_id" }] }),
      ),
      /422: bad model_id/,
    );
  });

  it("fails on a reply without text", async () => {
    await assert.rejects(
      transcribeWithScribe(
        audio(),
        OPTIONS,
        new AbortController().signal,
        fakeFetch(200, { words: [] }),
      ),
      /without a transcript/,
    );
  });
});

describe("plugin", () => {
  const saved = process.env[API_KEY_ENV];
  afterEach(() => {
    if (saved === undefined) delete process.env[API_KEY_ENV];
    else process.env[API_KEY_ENV] = saved;
  });

  async function load(values: Record<string, unknown>) {
    let service: any = null;
    const bb = {
      settings: {
        define(descriptors: Record<string, { default?: unknown }>) {
          const defaults = Object.fromEntries(
            Object.entries(descriptors)
              .filter(([, d]) => "default" in d)
              .map(([key, d]) => [key, d.default]),
          );
          return { get: async () => ({ ...defaults, ...values }) };
        },
      },
      experimental_aiServices: {
        register(declaration: unknown) {
          service = declaration;
          return { dispose() {} };
        },
      },
    };
    await plugin(bb as any);
    return service;
  }

  it("is not ready without a key", async () => {
    delete process.env[API_KEY_ENV];
    const service = await load({});
    assert.equal(service.id, "scribe");
    assert.equal((await service.status()).ready, false);
    await assert.rejects(
      service.transcribe(audio(), { signal: new AbortController().signal, hint: null }),
      /No ElevenLabs API key/,
    );
  });

  it("takes the key from the environment or the setting", async () => {
    process.env[API_KEY_ENV] = "from-env";
    assert.equal((await (await load({})).status()).ready, true);
    delete process.env[API_KEY_ENV];
    assert.equal(
      (await (await load({ apiKey: "from-setting" })).status()).ready,
      true,
    );
  });

  it("ignores an endpoint or model outside the lists", async () => {
    process.env[API_KEY_ENV] = "from-env";
    const captured: Captured[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch(200, { text: "ok" }, captured);
    try {
      const service = await load({ endpoint: "https://evil.example", model: "other" });
      await service.transcribe(audio(), { signal: new AbortController().signal, hint: null });
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(captured[0].url, "https://api.elevenlabs.io/v1/speech-to-text");
    assert.equal(captured[0].form.get("model_id"), "scribe_v3");
  });
});

describe("transcribeWithScribe safety", () => {
  it("refuses a recording over the size limit without sending it", async () => {
    const captured: Captured[] = [];
    const big = { size: MAX_AUDIO_BYTES + 1, name: "", type: "audio/webm" } as File;
    await assert.rejects(
      transcribeWithScribe(big, OPTIONS, new AbortController().signal, fakeFetch(200, { text: "x" }, captured)),
      /too large/,
    );
    assert.equal(captured.length, 0);
  });

  it("does not follow redirects and keeps upstream details short", async () => {
    let redirect: RequestRedirect | undefined;
    const long = (async (_url: string, init: RequestInit) => {
      redirect = init.redirect;
      return Response.json({ detail: "x".repeat(1000) }, { status: 400 });
    }) as unknown as typeof fetch;
    await assert.rejects(
      transcribeWithScribe(audio(), OPTIONS, new AbortController().signal, long),
      (error: Error) => error.message.length < 400,
    );
    assert.equal(redirect, "error");
  });
});
