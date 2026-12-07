// "Read aloud" on bb's assistant messages, and on text selected in them.
//
// The message is cut into pieces (text.ts); each piece goes to this plugin's
// server route, which returns ElevenLabs speech as MP3. Pieces play one after
// another through Web Audio while the next one loads. A second click on the
// same message stops it.
//
// The plugin's settings page also gets a "Links" section with the ElevenLabs
// pages that its settings need.
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { definePluginApp, UrlLink } from "@get-bb/plugin-sdk/app";
import { LINK_LIST } from "./links.ts";
import { speakableText, splitIntoChunks } from "./text.ts";

const PLUGIN_ID = "elevenlabs-read-aloud";
const SPEAK_URL = `/api/v1/plugins/${PLUGIN_ID}/http/speak`;

interface PlayerState {
  /** What is being read: a message id, or a message id with ":selection". */
  key: string | null;
}

let state: PlayerState = { key: null };
const listeners = new Set<() => void>();
let current: { abort: AbortController; source: AudioBufferSourceNode | null } | null =
  null;
let audioContext: AudioContext | null = null;

function setState(next: PlayerState) {
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The shared AudioContext, resumed inside the click: Safari only lets a page
 * play sound that a user gesture started. On iOS, "playback" makes speech
 * audible with the ring switch on silent, as for a video.
 */
function unlockAudio(): AudioContext {
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";
  audioContext ??= new AudioContext();
  void audioContext.resume();
  return audioContext;
}

export function stopReading() {
  if (current) {
    current.abort.abort();
    try {
      current.source?.stop();
    } catch {
      // Not started yet.
    }
  }
  current = null;
  setState({ key: null });
}

async function fetchSpeech(
  chunks: readonly string[],
  index: number,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const response = await fetch(SPEAK_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: chunks[index],
      previousText: chunks[index - 1] ?? "",
      nextText: chunks[index + 1] ?? "",
    }),
    signal,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    throw new Error(
      typeof body?.error === "string"
        ? body.error
        : `Speech failed (HTTP ${response.status})`,
    );
  }
  return response.arrayBuffer();
}

function play(
  context: AudioContext,
  buffer: AudioBuffer,
  own: NonNullable<typeof current>,
): Promise<void> {
  return new Promise((resolve) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => resolve();
    own.abort.signal.addEventListener("abort", () => resolve(), { once: true });
    own.source = source;
    source.start();
  });
}

/** Start reading `text`; must be called inside the click handler. */
export function startReading(key: string, text: string) {
  stopReading();
  const context = unlockAudio();
  const { chunks, truncated } = splitIntoChunks(speakableText(text));
  if (chunks.length === 0) {
    toast("Nothing to read aloud in this message");
    return;
  }
  if (truncated) toast("Long message: reading the beginning only");
  const own = { abort: new AbortController(), source: null };
  current = own;
  setState({ key });
  const signal = own.abort.signal;

  void (async () => {
    try {
      let next = fetchSpeech(chunks, 0, signal);
      for (let index = 0; index < chunks.length; index += 1) {
        const bytes = await next;
        if (index + 1 < chunks.length) {
          next = fetchSpeech(chunks, index + 1, signal);
          next.catch(() => undefined);
        }
        const buffer = await context.decodeAudioData(bytes);
        if (signal.aborted) return;
        await play(context, buffer, own);
        if (signal.aborted) return;
      }
    } catch (error) {
      if (!signal.aborted) {
        toast.error(
          `Read aloud: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    } finally {
      if (current === own) {
        current = null;
        setState({ key: null });
      }
    }
  })();
}

function action(key: string, text: string, readingKey: string | null) {
  if (readingKey === key) {
    return { label: "Stop reading", icon: "Square", run: () => stopReading() };
  }
  return {
    label: "Read aloud",
    icon: "Play",
    run: () => startReading(key, text),
  };
}

function LinksSection() {
  return (
    <ul className="space-y-1 text-sm">
      {LINK_LIST.map(([label, href]) => (
        <li key={href}>
          <UrlLink href={href} target="_blank" rel="noreferrer" className="underline">
            {label}
          </UrlLink>
        </li>
      ))}
    </ul>
  );
}

export default definePluginApp((app) => {
  app.slots.settingsSection({
    id: "links",
    title: "Links",
    description: "ElevenLabs pages for the settings above.",
    component: LinksSection,
  });
  app.slots.messageAction<string | null>({
    id: "read-aloud",
    title: "Read aloud",
    icon: "Play",
    experimental_useData: () =>
      useSyncExternalStore(subscribe, () => state.key),
    experimental_item: ({ message, data }) =>
      message.role === "assistant" &&
      message.experimental_settled &&
      message.text.trim().length > 0
        ? action(message.id, message.text, data)
        : null,
    experimental_selectionItem: ({ message, selection, data }) =>
      selection.text.trim().length > 0
        ? action(`${message.id}:selection`, selection.text, data)
        : null,
  });
});
