// Voice input for bb through ElevenLabs Scribe speech to text.
//
// bb records the composer microphone in the browser (WebM/Opus in Chrome,
// MP4/AAC in Safari and the iOS app), sends the recording to its server and
// hands it to the AI service picked for the `voice` task. This plugin
// registers such a service: it posts the recording to the ElevenLabs
// speech-to-text API and returns the text.
//
// The API key comes from the plugin setting `apiKey` (a secret setting, which
// bb keeps in a 0600 file and never sends to the browser) or, when that is
// empty, from the environment variable ELEVENLABS_API_KEY of the bb service.
//
// Settings are checked against the lists below before use, recordings over
// MAX_AUDIO_BYTES are refused, and requests to ElevenLabs time out.
//
// When the key's credits run out or ElevenLabs is down, the service reports
// itself not ready for a while (see Pause), so that bb's automatic voice
// selection goes straight to the next service, such as Codex.
//
// Only types are imported, so the plugin has no dependencies to install.
import type {
  BbPluginApi,
  PluginAiServiceStatus,
} from "@get-bb/plugin-sdk";

import { LINKS } from "./links.ts";

export const API_KEY_ENV = "ELEVENLABS_API_KEY";
export const SERVICE_ID = "scribe";
export const MODELS = ["scribe_v3", "scribe_v2"] as const;
export const ENDPOINTS = [
  "https://api.elevenlabs.io",
  "https://api.eu.residency.elevenlabs.io",
  "https://api.us.elevenlabs.io",
] as const;

// ElevenLabs limits for batch keyterms.
const MAX_KEYTERMS = 1000;
const MAX_KEYTERM_CHARS = 50;
const MAX_KEYTERM_WORDS = 5;
const KEYTERM_FORBIDDEN = /[<>{}[\]\\]/;
const LANGUAGE_CODE = /^([a-z]{2,3})?$/;
/** Dictated recordings are far smaller; a larger one is refused. */
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
/** A request to ElevenLabs that takes longer is aborted. */
export const REQUEST_TIMEOUT_MS = 120_000;
const MAX_DETAIL_CHARS = 300;
/** How long the service stays paused after the credits ran out. */
export const QUOTA_PAUSE_MS = 15 * 60_000;
/** How long the service stays paused after ElevenLabs failed to answer. */
export const OUTAGE_PAUSE_MS = 2 * 60_000;

/** Why a request failed, as far as pausing the service goes. */
export type FailureKind = "quota" | "outage" | "other";

/** An error from ElevenLabs, with what it means for the next requests. */
export class ScribeError extends Error {
  kind: FailureKind;
  constructor(message: string, kind: FailureKind) {
    super(message);
    this.name = "ScribeError";
    this.kind = kind;
  }
}

/** How a failed request counts: quota, outage, or a problem of this request. */
export function failureKind(error: unknown, callerAborted: boolean): FailureKind {
  if (error instanceof ScribeError) return error.kind;
  if (callerAborted) return "other";
  // Network errors and our own timeout: ElevenLabs is unreachable.
  return "outage";
}

/**
 * Marks the service not ready for a while after the credits ran out or
 * ElevenLabs was unreachable, so bb's automatic selection skips it.
 */
export class Pause {
  until = 0;
  reason = "";
  now: () => number;
  constructor(now: () => number = Date.now) {
    this.now = now;
  }
  record(kind: FailureKind, message: string): void {
    if (kind === "other") return;
    const ms = kind === "quota" ? QUOTA_PAUSE_MS : OUTAGE_PAUSE_MS;
    this.until = Math.max(this.until, this.now() + ms);
    this.reason = message;
  }
  clear(): void {
    this.until = 0;
    this.reason = "";
  }
  /** The reason while paused, else null. */
  active(): string | null {
    return this.now() < this.until ? this.reason : null;
  }
}

/** The value if the list has it, else the fallback. */
function oneOf<T extends string>(value: unknown, list: readonly T[], fallback: T): T {
  return list.includes(value as T) ? (value as T) : fallback;
}

export interface ScribeOptions {
  apiKey: string;
  endpoint: string;
  model: string;
  language: string;
  keyterms: readonly string[];
  noVerbatim: boolean;
}

/** One term per line or comma; blank, too long or forbidden terms dropped. */
export function parseKeyterms(text: string): string[] {
  const seen = new Set<string>();
  for (const raw of text.split(/[\n,]/)) {
    const term = raw.trim().replace(/\s+/g, " ");
    if (term.length === 0 || term.length > MAX_KEYTERM_CHARS) continue;
    if (term.split(" ").length > MAX_KEYTERM_WORDS) continue;
    if (KEYTERM_FORBIDDEN.test(term)) continue;
    seen.add(term);
    if (seen.size >= MAX_KEYTERMS) break;
  }
  return [...seen];
}

function fileNameFor(audio: File): string {
  if (audio.name) return audio.name;
  const type = audio.type.toLowerCase();
  if (type.includes("mp4") || type.includes("m4a") || type.includes("aac")) {
    return "voice-input.m4a";
  }
  if (type.includes("ogg")) return "voice-input.ogg";
  if (type.includes("wav")) return "voice-input.wav";
  if (type.includes("mpeg") || type.includes("mp3")) return "voice-input.mp3";
  return "voice-input.webm";
}

/** The error of a failed reply, without echoing anything we sent. */
async function replyError(response: Response): Promise<ScribeError> {
  let detail = "";
  let status = "";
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
        if (typeof v.status === "string") status = v.status;
      }
    }
  } catch {
    // Not JSON: keep the status line only.
  }
  if (detail.length > MAX_DETAIL_CHARS) detail = `${detail.slice(0, MAX_DETAIL_CHARS)}…`;
  const quota =
    status === "quota_exceeded" ||
    response.status === 402 ||
    ([401, 429].includes(response.status) && /quota|credits/i.test(detail));
  if (quota) {
    return new ScribeError(
      `The ElevenLabs credits of the key are used up (${response.status})${detail ? `: ${detail}` : ""}`,
      "quota",
    );
  }
  if (response.status === 401) {
    return new ScribeError(
      "ElevenLabs refused the API key (401). Check the key of the ElevenLabs ASR plugin.",
      "other",
    );
  }
  const suffix = detail ? `: ${detail}` : "";
  if (response.status === 429) {
    return new ScribeError(`ElevenLabs is busy (429)${suffix}`, "outage");
  }
  return new ScribeError(
    `ElevenLabs answered ${response.status}${suffix}`,
    response.status >= 500 ? "outage" : "other",
  );
}

export async function transcribeWithScribe(
  audio: File,
  options: ScribeOptions,
  signal: AbortSignal,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  if (audio.size > MAX_AUDIO_BYTES) {
    throw new ScribeError(
      `The recording is too large (${Math.ceil(audio.size / 1024 / 1024)} MB, at most ${MAX_AUDIO_BYTES / 1024 / 1024} MB)`,
      "other",
    );
  }
  const form = new FormData();
  form.append("model_id", options.model);
  form.append("file", audio, fileNameFor(audio));
  if (options.language) form.append("language_code", options.language);
  form.append("tag_audio_events", "false");
  form.append("timestamps_granularity", "none");
  form.append("diarize", "false");
  if (options.noVerbatim) form.append("no_verbatim", "true");
  for (const term of options.keyterms) form.append("keyterms", term);

  const response = await fetchImpl(`${options.endpoint}/v1/speech-to-text`, {
    method: "POST",
    headers: { "xi-api-key": options.apiKey },
    body: form,
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    redirect: "error",
  });
  if (!response.ok) {
    throw await replyError(response);
  }
  const body = (await response.json()) as { text?: unknown };
  if (typeof body.text !== "string") {
    throw new ScribeError("ElevenLabs answered without a transcript", "other");
  }
  return body.text.trim();
}

export default async function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    apiKey: {
      type: "string",
      label: "API key",
      description: `ElevenLabs API key with Speech to Text access, from ${LINKS.apiKeys} (usage: ${LINKS.usage}). Empty: the ${API_KEY_ENV} environment variable of the bb service.`,
      secret: true,
    },
    model: {
      type: "select",
      label: "Model",
      description: `Compared at ${LINKS.models}.`,
      options: [...MODELS],
      experimental_optionLabels: {
        scribe_v3: "Scribe v3 (default)",
        scribe_v2: "Scribe v2",
      },
      default: "scribe_v3",
    },
    language: {
      type: "string",
      label: "Language",
      description:
        `ISO 639 code such as ru or de to force one language (supported: ${LINKS.languages}). Empty: detect the language of every recording (Russian, German and English all work).`,
      default: "",
    },
    keyterms: {
      type: "string",
      label: "Key terms",
      description:
        `Names and terms Scribe should spell right, one per line (at most 5 words and 50 characters each). Any term adds 20% to the price of a recording. See keyterms in ${LINKS.keyterms}.`,
      experimental_multiline: true,
      default: "",
    },
    noVerbatim: {
      type: "boolean",
      label: "Clean transcript",
      description:
        "Leave out filler words, false starts and noises, which suits dictated prompts.",
      default: true,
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

  async function currentOptions(): Promise<ScribeOptions | null> {
    const values = await settings.get();
    const fromSetting =
      typeof values.apiKey === "string" ? values.apiKey.trim() : "";
    const apiKey = fromSetting || (process.env[API_KEY_ENV] ?? "").trim();
    if (!apiKey) return null;
    const language = values.language.trim().toLowerCase();
    return {
      apiKey,
      endpoint: oneOf(values.endpoint, ENDPOINTS, ENDPOINTS[0]),
      model: oneOf(values.model, MODELS, MODELS[0]),
      language: LANGUAGE_CODE.test(language) ? language : "",
      keyterms: parseKeyterms(values.keyterms),
      noVerbatim: values.noVerbatim,
    };
  }

  const pause = new Pause();

  bb.experimental_aiServices.register({
    id: SERVICE_ID,
    displayName: "ElevenLabs ASR",
    async transcribe(audio, { signal }) {
      // bb's hint is the prompt text before the cursor, not a list of
      // terms, so it is not sent: keyterms come from the setting only.
      const options = await currentOptions();
      if (options === null) {
        throw new Error(
          `No ElevenLabs API key: set it in the plugin settings or as ${API_KEY_ENV}`,
        );
      }
      try {
        const text = await transcribeWithScribe(audio, options, signal);
        pause.clear();
        return text;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        pause.record(failureKind(error, signal.aborted), message);
        throw error;
      }
    },
    async status(): Promise<PluginAiServiceStatus> {
      if ((await currentOptions()) === null) {
        return {
          ready: false,
          message: `Add an ElevenLabs API key in the plugin settings or as ${API_KEY_ENV}`,
        };
      }
      const paused = pause.active();
      if (paused !== null) {
        const at = new Date(pause.until).toISOString().slice(11, 16);
        return { ready: false, message: `Paused until ${at} UTC: ${paused}` };
      }
      return { ready: true };
    },
  });
}
