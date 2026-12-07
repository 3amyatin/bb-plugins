// Run: node --test plugins/elevenlabs-read-aloud/*.test.ts (Node 22.18+).
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import plugin, {
  API_KEY_ENV,
  DEFAULT_VOICE_ID,
  MAX_AUDIO_BYTES,
  SpendLimiter,
  VOICES,
  parseSpeechRequest,
  synthesize,
  type SpeechOptions,
} from "./server.ts";

const OPTIONS: SpeechOptions = {
  apiKey: "test-key",
  endpoint: "https://api.elevenlabs.io",
  model: "eleven_multilingual_v2",
  voiceId: "voice1234567",
  speed: 1,
};

interface Captured {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

function fakeFetch(
  status: number,
  body: BodyInit | object,
  captured: Captured[] = [],
): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    captured.push({
      url,
      headers: init.headers as Record<string, string>,
      body: JSON.parse(init.body as string),
    });
    return status === 200
      ? new Response(body as BodyInit, { headers: { "content-type": "audio/mpeg" } })
      : Response.json(body, { status });
  }) as unknown as typeof fetch;
}

describe("parseSpeechRequest", () => {
  it("takes text and trims the context", () => {
    assert.deepEqual(
      parseSpeechRequest({ text: " Привет ", previousText: "a".repeat(600), nextText: "b" }),
      { text: "Привет", previousText: "a".repeat(500), nextText: "b" },
    );
  });

  it("refuses empty and oversized text", () => {
    assert.match(String(parseSpeechRequest({ text: " " })), /non-empty/);
    assert.match(String(parseSpeechRequest({ text: "x".repeat(2501) })), /at most/);
    assert.match(String(parseSpeechRequest(null)), /JSON object/);
  });
});

describe("synthesize", () => {
  it("posts the text to the voice and returns the audio", async () => {
    const captured: Captured[] = [];
    const audio = await synthesize(
      { text: "Hallo", previousText: "Vorher.", nextText: "" },
      OPTIONS,
      new AbortController().signal,
      fakeFetch(200, new Uint8Array([1, 2, 3]), captured),
    );
    assert.deepEqual([...new Uint8Array(audio)], [1, 2, 3]);
    const [call] = captured;
    assert.equal(
      call.url,
      "https://api.elevenlabs.io/v1/text-to-speech/voice1234567?output_format=mp3_44100_128",
    );
    assert.equal(call.headers["xi-api-key"], "test-key");
    assert.deepEqual(call.body, {
      text: "Hallo",
      model_id: "eleven_multilingual_v2",
      previous_text: "Vorher.",
    });
  });

  it("sends the speed when it is not the voice's own", async () => {
    const captured: Captured[] = [];
    await synthesize(
      { text: "Hi", previousText: "", nextText: "" },
      { ...OPTIONS, speed: 1.2 },
      new AbortController().signal,
      fakeFetch(200, new Uint8Array([1]), captured),
    );
    assert.deepEqual(captured[0].body.voice_settings, { speed: 1.2 });
  });

  it("sends no context to eleven_v3", async () => {
    const captured: Captured[] = [];
    await synthesize(
      { text: "Hi", previousText: "a", nextText: "b" },
      { ...OPTIONS, model: "eleven_v3" },
      new AbortController().signal,
      fakeFetch(200, new Uint8Array([1]), captured),
    );
    assert.deepEqual(captured[0].body, { text: "Hi", model_id: "eleven_v3" });
  });

  it("explains a refused key without repeating it", async () => {
    await assert.rejects(
      synthesize(
        { text: "Hi", previousText: "", nextText: "" },
        OPTIONS,
        new AbortController().signal,
        fakeFetch(401, { detail: { status: "missing_permissions", message: "needs text_to_speech" } }),
      ),
      (error: Error) =>
        /401.*text_to_speech.*Text to Speech access/.test(error.message) &&
        !error.message.includes("test-key"),
    );
  });
});

describe("plugin route", () => {
  const saved = process.env[API_KEY_ENV];
  afterEach(() => {
    if (saved === undefined) delete process.env[API_KEY_ENV];
    else process.env[API_KEY_ENV] = saved;
  });

  async function load(values: Record<string, unknown>) {
    let handler: any = null;
    const bb = {
      log: { warn() {}, info() {}, debug() {}, error() {} },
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
      http: {
        route(method: string, path: string, fn: unknown) {
          assert.equal(method, "POST");
          assert.equal(path, "/speak");
          handler = fn;
        },
      },
    };
    await plugin(bb as any);
    return (body: unknown) =>
      handler({
        req: {
          json: async () => body,
          raw: { signal: new AbortController().signal },
        },
      }) as Promise<Response>;
  }

  it("answers 503 without a key and 400 for bad input", async () => {
    delete process.env[API_KEY_ENV];
    assert.equal((await (await load({}))({ text: "Hi" })).status, 503);
    process.env[API_KEY_ENV] = "from-env";
    assert.equal((await (await load({}))({ text: "" })).status, 400);
  });

  it("offers the default voice and valid ids", () => {
    assert.ok(DEFAULT_VOICE_ID in VOICES);
    for (const id of Object.keys(VOICES)) assert.match(id, /^[A-Za-z0-9]{20}$/);
  });

  it("answers 429 over the hourly limit and ignores unknown endpoints", async () => {
    process.env[API_KEY_ENV] = "from-env";
    const captured: Captured[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch(200, new Uint8Array([1]), captured);
    try {
      const speak = await load({
        hourlyCharacterLimit: "5",
        endpoint: "https://evil.example",
        model: "not-a-model",
      });
      assert.equal((await speak({ text: "Hi" })).status, 200);
      const refused = await speak({ text: "Hello" });
      assert.equal(refused.status, 429);
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.equal(captured.length, 1);
    assert.match(captured[0].url, /^https:\/\/api\.elevenlabs\.io\//);
    assert.equal(captured[0].body.model_id, "eleven_multilingual_v2");
  });

  it("takes the other voice ID and the speed", async () => {
    process.env[API_KEY_ENV] = "from-env";
    const captured: Captured[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = fakeFetch(200, new Uint8Array([1]), captured);
    try {
      const speak = await load({ customVoiceId: " other1234567 ", speed: "0.8" });
      assert.equal((await speak({ text: "Hi" })).status, 200);
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.match(captured[0].url, /text-to-speech\/other1234567\?/);
    assert.deepEqual(captured[0].body.voice_settings, { speed: 0.8 });
  });
});

describe("SpendLimiter", () => {
  it("caps requests in flight", () => {
    const limiter = new SpendLimiter(1, () => 0);
    const release = limiter.acquire(10, 0);
    assert.equal(typeof release, "function");
    assert.match(String(limiter.acquire(10, 0)), /busy/);
    (release as () => void)();
    assert.equal(typeof limiter.acquire(10, 0), "function");
  });

  it("caps characters in a sliding hour", () => {
    let now = 0;
    const limiter = new SpendLimiter(5, () => now);
    (limiter.acquire(60, 100) as () => void)();
    assert.match(String(limiter.acquire(50, 100)), /100 characters an hour/);
    now = 60 * 60 * 1000 + 1;
    assert.equal(typeof limiter.acquire(50, 100), "function");
  });

  it("has no character cap at 0", () => {
    const limiter = new SpendLimiter(5, () => 0);
    for (let i = 0; i < 4; i += 1) {
      (limiter.acquire(1_000_000, 0) as () => void)();
    }
  });
});

describe("synthesize safety", () => {
  it("refuses a reply that is not audio", async () => {
    const notAudio = (async () =>
      new Response("<html>", { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
    await assert.rejects(
      synthesize({ text: "Hi", previousText: "", nextText: "" }, OPTIONS, new AbortController().signal, notAudio),
      /instead of audio/,
    );
  });

  it("refuses too much audio", async () => {
    const huge = (async () =>
      new Response(new Uint8Array(1), {
        headers: { "content-type": "audio/mpeg", "content-length": String(MAX_AUDIO_BYTES + 1) },
      })) as unknown as typeof fetch;
    await assert.rejects(
      synthesize({ text: "Hi", previousText: "", nextText: "" }, OPTIONS, new AbortController().signal, huge),
      /too much audio/,
    );
  });

  it("does not follow redirects and keeps upstream details short", async () => {
    let redirect: RequestRedirect | undefined;
    const long = (async (_url: string, init: RequestInit) => {
      redirect = init.redirect;
      return Response.json({ detail: "x".repeat(1000) }, { status: 400 });
    }) as unknown as typeof fetch;
    await assert.rejects(
      synthesize({ text: "Hi", previousText: "", nextText: "" }, OPTIONS, new AbortController().signal, long),
      (error: Error) => error.message.length < 400,
    );
    assert.equal(redirect, "error");
  });
});
