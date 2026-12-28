"""Private, interactive CME download. Run with python scripts/lse.py in a terminal."""
import csv
import getpass
import io
import json
import math
import os
import re
import sys
import tempfile
import warnings
from datetime import datetime, timezone, timedelta
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def export_csv(raw, contract, start, end):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["Timestamp", "Symbol", "Contract", "Source", "Open", "High", "Low", "Close"])
    seen = set()
    for row in csv.DictReader(io.StringIO(raw)):
        stamp = datetime.fromisoformat(row["time"])
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        stamp = stamp.astimezone(timezone.utc)
        values = [float(row[k]) for k in ("open", "high", "low", "close")]
        o, h, low, c = values
        if (stamp in seen or stamp.second or stamp.microsecond or not start <= stamp <= end
                or not all(map(math.isfinite, values)) or low > min(o, c) or h < max(o, c)
                or any(v * 4 != round(v * 4) for v in values)):
            raise ValueError()
        seen.add(stamp)
        writer.writerow([stamp.isoformat(), contract[:-2], contract, "LSE-CME", *values])
    if not seen:
        raise ValueError()
    return out.getvalue()


def main():
    warnings.simplefilter("error", getpass.GetPassWarning)
    key = os.getenv("LSE_KEY") or getpass.getpass("London Strategic Edge key (hidden, this run only): ")
    if not key or not key.isprintable():
        raise ValueError()
    client = build_opener(NoRedirect())

    def get(path, **params):
        url = "https://download.londonstrategicedge.com/v3/" + path
        if params:
            url += "?" + urlencode(params)
        with client.open(Request(url, headers={"X-API-Key": key}), timeout=90) as res:
            data = res.read(2000001)
            if len(data) > 2000000:
                raise ValueError()
            return data.decode("utf-8-sig")

    usage = json.loads(get("usage"))
    if "cme" not in usage["markets"]:
        print("No CME Globex access. Use your licensed exact-contract CSV instead.")
        return
    rows, week = usage["rows"], usage["weekly"]
    print("CME L1 history (months):", int(usage["history"]["cme"]["l1"]))
    for limits, used, maximum in [(rows, "used_today", "per_day"), (week, "used_bytes", "allowance_bytes")]:
        limit = int(limits[maximum])
        print(maximum, "used / limit (-1 unlimited):", int(limits[used]), "/", limit)
        if limit >= 0 and int(limits[used]) >= limit:
            return
    symbol = input("Exact CME code (MNQ or NQ, e.g. MNQH7, blank to finish): ").strip().upper()
    if not symbol:
        return
    if not re.fullmatch("M?NQ[HMUZ][0-9]", symbol):
        raise ValueError()
    fmt = "%Y-%m-%d %H:%M"
    start, end = [datetime.strptime(input(label + " UTC (YYYY-MM-DD HH:MM): "), fmt)
                  .replace(tzinfo=timezone.utc) for label in ("Start", "End")]
    if not timedelta(0) <= end - start <= timedelta(days=2):
        raise ValueError()
    count = (end - start).total_seconds() / 60 + 1
    if any(0 <= int(rows[k]) < count + used for k, used in
           [("per_export", 0), ("per_day", int(rows["used_today"]))]):
        print("Insufficient row allowance.")
        return
    info = json.loads(get("pairs", market="cme", symbol=symbol))
    def matches(obj):
        if isinstance(obj, list):
            return any(map(matches, obj))
        if isinstance(obj, dict):
            return obj.get("symbol") == symbol or any(map(matches, obj.values()))
        return False
    if not matches(info):
        print("Exact symbol unconfirmed. No download.")
        return
    print("Confirm expiry against your fills and check your license. Private review only.")
    if input("Download " + symbol + " one-minute bars using your quota? Type yes: ") != "yes":
        return
    raw = get("export", market="cme", symbol=symbol, data="candles", timeframe="1m",
              format="csv", **{"from": start.strftime(fmt + ":00"), "to": end.strftime(fmt + ":59")})
    csv_text = export_csv(raw, symbol, start, end)
    with tempfile.NamedTemporaryFile(mode="w", newline="", prefix="Floe-" + symbol + "-",
                                     suffix=".csv", delete=False) as file:
        file.write(csv_text)
        print("Import into Trade candles:", file.name)


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        print("Provider refused request. HTTP", error.code)
        sys.exit(1)
    except (Exception, KeyboardInterrupt):
        sys.exit("Stopped. Check terminal, credentials, contract, UTC range and provider response.")
