// Intl formatters take tens of microseconds to build and about one to use, and toLocaleString with options
// builds a new one on every call. Money and dates are formatted hundreds of times per screen, so build each kind once.
const made = new Map();

function get(kind, locale, opts) {
  const key = kind + "|" + (Array.isArray(locale) ? locale.join(",") : locale ?? "") + "|" + JSON.stringify(opts || {});
  let f = made.get(key);
  if (!f) {
    f = kind === "n" ? new Intl.NumberFormat(locale, opts) : new Intl.DateTimeFormat(locale, opts);
    made.set(key, f);
  }
  return f;
}

// The same text as n.toLocaleString(locale, opts).
export const formatNumber = (n, locale, opts) => get("n", locale, opts).format(n);
// The same text as d.toLocaleDateString(locale, opts) or d.toLocaleTimeString(locale, opts) when opts name the fields shown.
export const formatDate = (d, locale, opts) => (d instanceof Date && isNaN(d) ? "Invalid Date" : get("d", locale, opts).format(d));
