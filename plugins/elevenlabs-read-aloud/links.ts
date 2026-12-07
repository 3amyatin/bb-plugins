// ElevenLabs pages worth opening from the plugin settings. The setting
// descriptions name them as text (bb shows descriptions as plain text); the
// "Links" section of the settings page (app.tsx) makes them clickable.

export const LINKS = {
  apiKeys: "https://elevenlabs.io/app/developers/api-keys",
  myVoices: "https://elevenlabs.io/app/voice-lab",
  voiceLibrary: "https://elevenlabs.io/app/voice-library",
  usage: "https://elevenlabs.io/app/developers/analytics/usage",
  subscription: "https://elevenlabs.io/app/subscription",
  models: "https://elevenlabs.io/docs/overview/models",
  textToSpeech: "https://elevenlabs.io/docs/overview/capabilities/text-to-speech",
  dataResidency: "https://elevenlabs.io/docs/overview/administration/data-residency",
  source: "https://github.com/3amyatin/bb-plugins/tree/main/plugins/elevenlabs-read-aloud",
} as const;

/** The links section: label and address, in order. */
export const LINK_LIST: ReadonlyArray<readonly [string, string]> = [
  ["API keys", LINKS.apiKeys],
  ["My voices (copy a voice ID)", LINKS.myVoices],
  ["Voice library", LINKS.voiceLibrary],
  ["Usage", LINKS.usage],
  ["Plan and credits", LINKS.subscription],
  ["Models", LINKS.models],
  ["Text to speech guide", LINKS.textToSpeech],
  ["Data residency", LINKS.dataResidency],
  ["Plugin source", LINKS.source],
];
