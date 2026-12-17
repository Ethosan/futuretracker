const journal = "https://futuretracker.ethantam.dev/";
const session = chrome.storage.session;
async function handle(message, sender) {
  if (
    message.chartPlan &&
    /^https:\/\/(?:[\w-]+\.)*tradingview\.com\//i.test(sender.url)
  ) {
    const key = crypto.randomUUID();
    const now = Date.now();
    const old = Object.entries(await session.get(null)).filter(
      ([, v]) => now - v.time > 900000,
    );
    await session.remove(old.map(([k]) => k));
    await session.set({ [key]: { time: now, plan: message.chartPlan } });
    await chrome.tabs.create({ url: journal + "?draft=" + key + "#log-trade" });
    return true;
  }
  if (sender.url?.startsWith(journal) && message.readPlan) {
    const key = new URL(sender.url).searchParams.get("draft");
    if (!key || key !== message.readPlan) return null;
    const item = (await session.get(key))[key];
    await session.remove(key);
    return item && Date.now() - item.time < 900000 ? item.plan : null;
  }
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  handle(message, sender).then(reply, () => reply(null));
  return true;
});
