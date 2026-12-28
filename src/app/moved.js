// What Settings tells someone still using Floe at its old address, floe.ethantam.dev. Only people with
// a journal saved there see that address now (public/moved.js sends everyone else to floejournal.com),
// and how they move depends on where their journal lives.
export const NEW_HOME = "https://floejournal.com/";

export function movedMessage(host, mode) {
  if (host !== "floe.ethantam.dev") return null;
  const meta =
    mode === "cloud" || mode === "google"
      ? "Your journal is saved online. Open floejournal.com and sign in with the same Google account."
      : mode === "sheet"
        ? "Your journal is in your Google Sheet. Open floejournal.com and connect it with the same Apps Script link."
        : mode === "local"
          ? "Your journal is saved in this browser only. Choose Move to Floe cloud below, then sign in at floejournal.com."
          : "Open floejournal.com to keep using Floe.";
  return { title: "Floe now lives at floejournal.com", meta };
}
