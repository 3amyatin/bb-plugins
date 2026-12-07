// A "Links" section on the plugin's settings page, with the ElevenLabs pages
// that its settings need. The voice service itself is server-side (server.ts).
import { definePluginApp, UrlLink } from "@get-bb/plugin-sdk/app";
import { LINK_LIST } from "./links.ts";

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
});
