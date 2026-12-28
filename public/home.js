// floejournal.com/ is the landing page and the app lives at /app. Anyone who
// already uses the app goes straight there: a journal set up in this browser,
// the installed app, or an old link to the app such as /?demo or /#trades.
// A plain script in <head>, so it runs before the landing page draws.
(function () {
  var APP_PARAMS = ["demo", "connect", "draft", "session", "bg", "look"];
  var APP_HASH = /^#(today|home|trades|trade|insights|accounts|account|money|more|settings|heatmap|log-trade|trade-log|stats|charts|review|finance)(\/|$)/;

  function floeAppTarget(loc, hasJournal, installed) {
    var params = new URLSearchParams(loc.search);
    var appLink = APP_PARAMS.some(function (p) { return params.has(p); }) || APP_HASH.test(loc.hash);
    return hasJournal || installed || appLink ? "/app" + loc.search + loc.hash : null;
  }
  self.floeAppTarget = floeAppTarget;
  if (typeof location === "undefined" || typeof document === "undefined") return;

  var hasJournal = false;
  try { hasJournal = !!localStorage.getItem("tj_config"); } catch (e) {}
  var installed = navigator.standalone === true ||
    (typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches);
  var to = floeAppTarget(location, hasJournal, installed);
  if (to) location.replace(to);
})();
