// Reading messages aloud in bb through ElevenLabs text to speech.
//
// The frontend (app.tsx) adds a "Read aloud" action to assistant messages. It
// cuts the message into pieces and posts each to the route below, which asks
// ElevenLabs for speech and returns the MP3. The API key never reaches the
// browser.
//
// The key comes from the plugin setting `apiKey` (a secret setting) or, when
// that is empty, from the environment variable ELEVENLABS_API_KEY of the bb
// service. It needs Text to Speech access.
//
// Anyone signed in to this bb can use the route, so it spends credits only
// within limits: at most MAX_CONCURRENT requests at once and, unless the
// setting is 0, `hourlyCharacterLimit` characters an hour. Settings are
// checked against the lists below before use, requests to ElevenLabs time out,
// and only audio comes back to the browser.
//
// Only types are imported, so the plugin has no dependencies to install.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { LINKS } from "./links.ts";
import { MAX_CHUNK_CHARS } from "./text.ts";

export const API_KEY_ENV = "ELEVENLABS_API_KEY";
export const SPEAK_PATH = "/speak";
export const MODELS = [
  "eleven_multilingual_v2",
  "eleven_flash_v2_5",
  "eleven_v3",
] as const;
export const ENDPOINTS = [
  "https://api.elevenlabs.io",
  "https://api.eu.residency.elevenlabs.io",
  "https://api.us.elevenlabs.io",
] as const;
/** George, a premade voice every ElevenLabs plan can use. */
export const DEFAULT_VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";
/**
 * Voices offered in the settings: ElevenLabs' premade voices, which every
 * plan may use through the API (the free plan refuses library voices and
 * professional clones). Any other voice, such as one you designed, goes into
 * "Other voice ID".
 */
export const VOICES: Readonly<Record<string, string>> = {
  JBFqnCBsd6RMkjVDRZzb: "George (British, male, warm storyteller)",
  onwK4e9ZLuTAKqWW03F9: "Daniel (British, male, broadcaster)",
  nPczCjzI2devNBz1zQrb: "Brian (American, male, deep)",
  cjVigY5qzO86Huf0OWal: "Eric (American, male, smooth)",
  pqHfZKP75CvOlQylNhV4: "Bill (American, male, mature)",
  CwhRBWXzGAHq8TQ4Fs17: "Roger (American, male, laid-back)",
  IKne3meq5aSn9XLyUdCD: "Charlie (Australian, male, energetic)",
  SAz9YHcvj6GT2YYXdXww: "River (American, neutral, informative)",
  Xb7hH8MSUJpSbSDYk0k2: "Alice (British, female, educator)",
  pFZP5JQG7iQjIQuC4Bku: "Lily (British, female, velvety)",
  EXAVITQu4vr4xnSDxMaL: "Sarah (American, female, reassuring)",
  XrExE9yKIg1WjnnlVkGX: "Matilda (American, female, professional)",
  hpp4J3VqNfWAUOO0d1Us: "Bella (American, female, warm)",
  cgSgspJ2msm6clMCkdW9: "Jessica (American, female, bright)",
};
/** Speaking speeds ElevenLabs accepts (0.7 to 1.2; 1 is the voice's own). */
export const SPEEDS = ["0.7", "0.8", "0.9", "1.0", "1.1", "1.2"] as const;
const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;
const OUTPUT_FORMAT = "mp3_44100_128";
const CONTEXT_CHARS = 500;
/** Requests to ElevenLabs in flight at once; more get 429. */
export const MAX_CONCURRENT = 2;
/** A request to ElevenLabs that takes longer is aborted. */
export const REQUEST_TIMEOUT_MS = 60_000;
/** Speech for one piece is far smaller; a larger reply is refused. */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
export const DEFAULT_HOURLY_CHARACTERS = 20_000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_DETAIL_CHARS = 300;

/**
 * Spending guard of the route: requests in flight, and characters sent in
 * the last hour (a sliding window).
 */
export class SpendLimiter {
  private inFlight = 0;
  private readonly spent: { at: number; chars: number }[] = [];
  private readonly maxConcurrent: number;
  private readonly now: () => number;

  constructor(maxConcurrent: number = MAX_CONCURRENT, now: () => number = Date.now) {
    this.maxConcurrent = maxConcurrent;
    this.now = now;
  }

  /** A release function, or why the request must wait. */
  acquire(chars: number, hourlyLimit: number): (() => void) | string {
    if (this.inFlight >= this.maxConcurrent) {
      return "Read aloud is busy with other requests; try again in a moment";
    }
    const since = this.now() - HOUR_MS;
    while (this.spent.length > 0 && this.spent[0].at <= since) this.spent.shift();
    const used = this.spent.reduce((sum, entry) => sum + entry.chars, 0);
    if (hourlyLimit > 0 && used + chars > hourlyLimit) {
      return `Read aloud reached its limit of ${hourlyLimit} characters an hour (plugin setting)`;
    }
    this.spent.push({ at: this.now(), chars });
    this.inFlight += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.inFlight -= 1;
    };
  }
}

/** The value if the list has it, else the fallback. */
function oneOf<T extends string>(value: unknown, list: readonly T[], fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export interface SpeechOptions {
  apiKey: string;
  endpoint: string;
  model: string;
  voiceId: string;
  /** 0.7 to 1.2; 1 leaves the voice's own speed. */
  speed: number;
}

export interface SpeechRequest {
  text: string;
  previousText: string;
  nextText: string;
}

/** The request body, or a message saying what is wrong with it. */
export function parseSpeechRequest(body: unknown): SpeechRequest | string {
  if (!body || typeof body !== "object") return "Expected a JSON object";
  const { text, previousText, nextText } = body as Record<string, unknown>;
  if (typeof text !== "string" || text.trim().length === 0) {
    return "text must be a non-empty string";
  }
  if (text.length > MAX_CHUNK_CHARS) {
    return `text must be at most ${MAX_CHUNK_CHARS} characters`;
  }
  const context = (value: unknown) =>
    typeof value === "string" ? value.slice(-CONTEXT_CHARS) : "";
  return {
    text: text.trim(),
    previousText: context(previousText),
    nextText: typeof nextText === "string" ? nextText.slice(0, CONTEXT_CHARS) : "",
  };
}

/** The message of an error reply, without echoing anything we sent. */
async function errorMessage(response: Response): Promise<string> {
  let detail = "";
  try {
    const body: unknown = await response.json();
    if (body && typeof body === "object" && "detail" in body) {
      const value = (body as { detail: unknown }).detail;
      if (typeof value === "string") detail = value;
      else if (Array.isArray(value)) {
        detail = value
          .map((item) =>
            item && typeof item === "object" && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : "",
          )
          .filter(Boolean)
          .join("; ");
      } else if (value && typeof value === "object") {
        const v = value as { message?: unknown; status?: unknown };
        detail = String(v.message ?? v.status ?? "");
      }
    }
  } catch {
    // Not JSON: keep the status line only.
  }
  if (detail.length > MAX_DETAIL_CHARS) detail = `${detail.slice(0, MAX_DETAIL_CHARS)}…`;
  if (response.status === 401) {
    return `ElevenLabs refused the API key (401)${detail ? `: ${detail}` : ""}. The key needs Text to Speech access.`;
  }
  if (response.status === 429) {
    return `ElevenLabs is busy or the quota is used up (429)${detail ? `: ${detail}` : ""}`;
  }
  return `ElevenLabs answered ${response.status}${detail ? `: ${detail}` : ""}`;
}

/** Speech for one piece of text, as MP3 bytes. */
export async function synthesize(
  request: SpeechRequest,
  options: SpeechOptions,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<ArrayBuffer> {
  const url =
    `${options.endpoint}/v1/text-to-speech/${encodeURIComponent(options.voiceId)}` +
    `?output_format=${OUTPUT_FORMAT}`;
  const body: Record<string, unknown> = {
    text: request.text,
    model_id: options.model,
  };
  if (options.speed !== 1) {
    body.voice_settings = { speed: options.speed };
  }
  // eleven_v3 does not take the neighbouring text.
  if (options.model !== "eleven_v3") {
    if (request.previousText) body.previous_text = request.previousText;
    if (request.nextText) body.next_text = request.nextText;
  }
  const response = await fetchImpl(url, {
    method: "POST",
    headers: {
      "xi-api-key": options.apiKey,
      "content-type": "application/json",
      accept: "audio/mpeg",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    redirect: "error",
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("audio/")) {
    throw new Error(`ElevenLabs answered with ${type || "no content type"} instead of audio`);
  }
  const length = Number(response.headers.get("content-length") ?? "0");
  if (length > MAX_AUDIO_BYTES) throw new Error("ElevenLabs answered with too much audio");
  const audio = await response.arrayBuffer();
  if (audio.byteLength > MAX_AUDIO_BYTES) {
    throw new Error("ElevenLabs answered with too much audio");
  }
  return audio;
}

export default async function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    apiKey: {
      type: "string",
      label: "API key",
      description: `ElevenLabs API key with Text to Speech access, from ${LINKS.apiKeys} (usage: ${LINKS.usage}). Empty: the ${API_KEY_ENV} environment variable of the bb service.`,
      secret: true,
    },
    voiceId: {
      type: "select",
      label: "Voice",
      description:
        "The multilingual models speak Russian, German and English with any of these voices.",
      options: Object.keys(VOICES),
      experimental_optionLabels: { ...VOICES },
      default: DEFAULT_VOICE_ID,
    },
    customVoiceId: {
      type: "string",
      label: "Other voice ID",
      description:
        `Any other ElevenLabs voice ID (from My Voices, ${LINKS.myVoices}, or the library, ${LINKS.voiceLibrary}: voice menu, Copy voice ID); used instead of Voice when set. The free plan cannot use library voices or professional clones through the API.`,
      default: "",
    },
    speed: {
      type: "select",
      label: "Speed",
      options: [...SPEEDS],
      experimental_optionLabels: {
        "0.7": "0.7× (slowest)",
        "0.8": "0.8×",
        "0.9": "0.9×",
        "1.0": "1.0× (the voice's own)",
        "1.1": "1.1×",
        "1.2": "1.2× (fastest)",
      },
      default: "1.0",
    },
    model: {
      type: "select",
      label: "Model",
      description: `Compared at ${LINKS.models}.`,
      options: [...MODELS],
      experimental_optionLabels: {
        eleven_multilingual_v2: "Multilingual v2 (best quality, 1 credit per character)",
        eleven_flash_v2_5: "Flash v2.5 (fast, half the credits)",
        eleven_v3: "v3 (most expressive)",
      },
      default: "eleven_multilingual_v2",
    },
    hourlyCharacterLimit: {
      type: "string",
      label: "Characters an hour",
      description: `Most characters sent to ElevenLabs in any hour, to cap spending (multilingual v2 costs 1 credit per character). 0: no limit. Usage: ${LINKS.usage}.`,
      default: String(DEFAULT_HOURLY_CHARACTERS),
    },
    endpoint: {
      type: "select",
      label: "API address",
      description: `Data residency: ${LINKS.dataResidency}.`,
      options: [...ENDPOINTS],
      experimental_optionLabels: {
        "https://api.elevenlabs.io": "Default (api.elevenlabs.io)",
        "https://api.eu.residency.elevenlabs.io":
          "EU data residency (plans that include it)",
        "https://api.us.elevenlabs.io": "United States",
      },
      default: "https://api.elevenlabs.io",
    },
  });

  const limiter = new SpendLimiter();

  async function hourlyLimit(): Promise<number> {
    const raw = String((await settings.get()).hourlyCharacterLimit ?? "").trim();
    const value = Number(raw);
    return raw !== "" && Number.isInteger(value) && value >= 0
      ? value
      : DEFAULT_HOURLY_CHARACTERS;
  }

  async function currentOptions(): Promise<SpeechOptions | null> {
    const values = await settings.get();
    const fromSetting =
      typeof values.apiKey === "string" ? values.apiKey.trim() : "";
    const apiKey = fromSetting || (process.env[API_KEY_ENV] ?? "").trim();
    if (!apiKey) return null;
    const custom = values.customVoiceId.trim();
    const voiceId = custom || values.voiceId;
    const speed = Number(values.speed);
    return {
      apiKey,
      endpoint: oneOf(values.endpoint, ENDPOINTS, ENDPOINTS[0]),
      model: oneOf(values.model, MODELS, MODELS[0]),
      voiceId: VOICE_ID.test(voiceId) ? voiceId : DEFAULT_VOICE_ID,
      speed: speed >= 0.7 && speed <= 1.2 ? speed : 1,
    };
  }

  bb.http.route("POST", SPEAK_PATH, async (context) => {
    const options = await currentOptions();
    if (options === null) {
      return Response.json(
        {
          error: `No ElevenLabs API key: set it in the plugin settings or as ${API_KEY_ENV}`,
        },
        { status: 503 },
      );
    }
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return Response.json({ error: "Expected a JSON body" }, { status: 400 });
    }
    const request = parseSpeechRequest(body);
    if (typeof request === "string") {
      return Response.json({ error: request }, { status: 400 });
    }
    const release = limiter.acquire(request.text.length, await hourlyLimit());
    if (typeof release === "string") {
      return Response.json({ error: release }, { status: 429 });
    }
    try {
      const audio = await synthesize(request, options, context.req.raw.signal);
      return new Response(audio, {
        headers: {
          "content-type": "audio/mpeg",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      bb.log.warn(`speech failed: ${message}`);
      return Response.json({ error: message }, { status: 502 });
    } finally {
      release();
    }
  });
}
