// ElevenLabs pages worth opening from the plugin settings. The setting
// descriptions name them as text (bb shows descriptions as plain text); the
// "Links" section of the settings page (app.tsx) makes them clickable.

export const LINKS = {
  apiKeys: "https://elevenlabs.io/app/developers/api-keys",
  usage: "https://elevenlabs.io/app/developers/analytics/usage",
  subscription: "https://elevenlabs.io/app/subscription",
  models: "https://elevenlabs.io/docs/overview/models",
  speechToText: "https://elevenlabs.io/docs/overview/capabilities/speech-to-text",
  languages:
    "https://elevenlabs.io/docs/overview/capabilities/speech-to-text#supported-languages",
  keyterms: "https://elevenlabs.io/docs/api-reference/speech-to-text/convert",
  dataResidency: "https://elevenlabs.io/docs/overview/administration/data-residency",
  source: "https://github.com/3amyatin/bb-plugins/tree/main/plugins/elevenlabs-scribe",
} as const;

/** The links section: label and address, in order. */
export const LINK_LIST: ReadonlyArray<readonly [string, string]> = [
  ["API keys", LINKS.apiKeys],
  ["Usage", LINKS.usage],
  ["Plan and credits", LINKS.subscription],
  ["Models", LINKS.models],
  ["Speech to text guide", LINKS.speechToText],
  ["Supported languages", LINKS.languages],
  ["Key terms (API reference)", LINKS.keyterms],
  ["Data residency", LINKS.dataResidency],
  ["Plugin source", LINKS.source],
];
