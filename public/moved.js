// Floe moved from floe.ethantam.dev to floejournal.com on 28 Dec 2026. Both addresses serve the same
// Cloudflare Pages project, but a browser keeps each address's saved data apart. So on the old
// address, someone with nothing set up there goes straight to floejournal.com (same page, query and
// hash, so demo and extension links keep working), and someone whose journal is saved there stays,
// so nothing is stranded; Settings shows them how to move it. A plain script, run before the app.
(function (root) {
  var OLD = "floe.ethantam.dev";
  var HOME = "https://floejournal.com";
  function movedTarget(loc, storage) {
    if (!loc || loc.hostname !== OLD) return null;
    var setUp = false;
    try {
      setUp = !!storage.getItem("tj_config");
    } catch (e) {
      setUp = true; // storage blocked: stay, rather than risk hiding a journal
    }
    return setUp ? null : HOME + loc.pathname + loc.search + loc.hash;
  }
  root.floeMovedTarget = movedTarget;
  if (typeof location !== "undefined") {
    var storage = null;
    try {
      storage = root.localStorage; // reading it throws where storage is blocked
    } catch (e) {}
    var to = movedTarget(location, storage);
    if (to) location.replace(to);
  }
})(typeof window !== "undefined" ? window : globalThis);
