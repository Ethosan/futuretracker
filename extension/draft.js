const journal = "https://floejournal.com/";
// The older address runs the same app, so a journal open there still counts.
const isJournal = (url) =>
  [journal, "https://futuretracker.ethantam.dev/"].some((base) =>
    url?.startsWith(base),
  );
const session = chrome.storage.session;
// Activity indicators live only for the browser session, never in the trade queue.
chrome.storage.onChanged?.addListener((changes, area) => {
  if (area === "local" && Object.entries(changes).some(([key, change]) =>
    key !== "autoCapture" && change.newValue && !change.oldValue)) {
    void session.set({ lastCapture: Date.now() });
  }
});
async function handle(message, sender) {
  if (message === "delivered" && isJournal(sender.url) && sender.tab) {
    await session.set({ lastDelivery: Date.now() });
    return true;
  }
  if (
    message === "journalOpen" &&
    sender.tab &&
    isJournal(sender.url)
  ) {
    await session.set({ ["journal:" + sender.tab.id]: { tab: sender.tab.id } });
    return true;
  }
  // Only the extension popup may persist or revoke automatic capture.
  if (message.capture && sender.url === chrome.runtime.getURL("popup.html")) {
    const id = "trade-capture";
    const { autoCapture } = await chrome.storage.local.get("autoCapture");
    if (message.capture === "stop") {
      await chrome.storage.local.remove("autoCapture");
      await chrome.scripting
        .unregisterContentScripts({ ids: [id] })
        .catch(() => {});
      if (autoCapture)
        await chrome.permissions.remove({
          origins: [autoCapture.origin + "/*"],
        });
      return true;
    }
    const { origin, name } = message.capture;
    if (
      autoCapture ||
      !/^https:\/\/(?:[\w-]+\.)*tradesystem\.io$/i.test(origin) ||
      !name
    )
      return false;
    const matches = [origin + "/*"];
    if (!(await chrome.permissions.contains({ origins: matches })))
      return false;
    await chrome.scripting
      .unregisterContentScripts({ ids: [id] })
      .catch(() => {});
    await chrome.scripting.registerContentScripts([
      {
        id,
        matches,
        js: ["explorer.js", "watch.js"],
        persistAcrossSessions: true,
      },
    ]);
    await chrome.storage.local.set({ autoCapture: { origin, name } });
    return true;
  }
  if (
    message.chartPlan &&
    /^https:\/\/(?:[\w-]+\.)*(?:tradingview|tradovate)\.com\//i.test(sender.url)
  ) {
    const key = crypto.randomUUID();
    const now = Date.now();
    const old = Object.entries(await session.get(null)).filter(
      ([, v]) => v.plan && now - v.time > 900000,
    );
    await session.remove(old.map(([k]) => k));
    await session.set({ [key]: { time: now, plan: message.chartPlan } });
    await chrome.tabs.create({ url: journal + "?draft=" + key + "#log-trade" });
    return true;
  }
  if (isJournal(sender.url) && message.readPlan) {
    const key = new URL(sender.url).searchParams.get("draft");
    if (!key || key !== message.readPlan) return null;
    const item = (await session.get(key))[key];
    if (!item?.plan) return null;
    await session.remove(key);
    return item && Date.now() - item.time < 900000 ? item.plan : null;
  }
}
chrome.tabs.onRemoved?.addListener((id) => session.remove("journal:" + id));
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(reply, () => reply(null));
  return true;
});

// Revoking browser access also cancels the saved opt-in.
chrome.permissions?.onRemoved.addListener(async () => {
  const { autoCapture } = await chrome.storage.local.get("autoCapture");
  if (
    autoCapture &&
    !(await chrome.permissions.contains({
      origins: [autoCapture.origin + "/*"],
    }))
  ) {
    await chrome.storage.local.remove("autoCapture");
    await chrome.scripting
      .unregisterContentScripts({ ids: ["trade-capture"] })
      .catch(() => {});
  }
});
