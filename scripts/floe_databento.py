"""Local, foreground CME bar export for Floe. No broker account access."""
import csv
import getpass
import logging
import math
import os
import re
import sys
import tempfile
import warnings
from datetime import datetime, timedelta, timezone
from decimal import Decimal

UTC = timezone.utc
FORMAT = "%Y-%m-%d %H:%M"
SCALE = Decimal(10**9)


def minute_record(record):
    seconds, remainder = divmod(record.ts_event, 10**9)
    if seconds % 60 or remainder:
        raise ValueError("Not a whole minute")
    prices = [Decimal(getattr(record, k)) / SCALE for k in ("open", "high", "low", "close")]
    o, h, low, c = prices
    if max(o, c) > h or min(o, c) < low or any(abs(p) >= 10**9 for p in prices):
        raise ValueError("Invalid prices")
    return [datetime.fromtimestamp(seconds, UTC).isoformat(), *prices]


def write_bars(records, symbol, db, live):
    instrument = None
    previous = None
    with tempfile.NamedTemporaryFile(mode="w", newline="", prefix="Floe-" + symbol + "-",
                                     suffix=".csv", delete=False) as output:
        csv_out = csv.writer(output)
        csv_out.writerow(["Timestamp", "Open", "High", "Low", "Close", "Contract", "Source"])
        output.flush()
        print("Private file:", output.name, flush=True)
        if live:
            print("Select Follow an updating file after the first bar. Press Ctrl+C to disconnect.")
        for record in records:
            if isinstance(record, db.ErrorMsg):
                raise ValueError("Subscription refused")
            if not isinstance(record, db.OHLCVMsg):
                continue
            if instrument is not None and record.instrument_id != instrument:
                raise ValueError("Contract changed")
            instrument = record.instrument_id
            if previous is not None and record.ts_event <= previous:
                raise ValueError("Repeated or unordered minute")
            previous = record.ts_event
            row = minute_record(record)
            csv_out.writerow([*row, symbol, "Databento"])
            if live:
                output.flush()
                print("Latest minute:", row[0], end="\r", flush=True)
        if previous is None:
            print("No matching one-minute bars returned.")


def run(db, key, mode, symbol, start, end=None):
    request = dict(dataset="GLBX.MDP3", schema="ohlcv-1m", symbols=symbol,
                   stype_in="raw_symbol", start=start)
    if mode == "history":
        if end is None or not timedelta(0) < end-start <= timedelta(days=7):
            raise ValueError("Use at most seven days")
        client = db.Historical(key=key)
        estimate = client.metadata.get_cost(**request, end=end)
        if not math.isfinite(estimate) or estimate < 0:
            raise ValueError("No valid estimate")
        print(f"Estimated historical usage: USD {estimate:.8f}. This is not a hard cap.")
        if input("Type download to authorize this request: ") != "download":
            return
        write_bars(client.timeseries.get_range(**request, end=end), symbol, db, False)
    elif mode == "live":
        if input("Existing CME live entitlement required. Type connect to use your plan: ") != "connect":
            return
        client = db.Live(key=key)
        try:
            client.subscribe(**request)
            write_bars(client, symbol, db, True)
        finally:
            client.stop()


def main():
    logging.disable(logging.CRITICAL)
    warnings.simplefilter("ignore")
    warnings.simplefilter("error", getpass.GetPassWarning)
    try:
        import databento as db
    except ImportError:
        sys.exit("Install the official client with python -m pip install databento")
    mode = input("Mode (history or live): ").strip().lower()
    if mode not in ("history", "live"):
        return
    symbol = input("Exact raw CME contract as saved in Floe (e.g. MNQH7): ").strip().upper()
    if not re.fullmatch(r"[A-Z0-9]{1,8}[FGHJKMNQUVXZ][0-9]{1,2}", symbol):
        sys.exit("Use one contract with a month and year code.")
    if mode == "history":
        start, end = [datetime.strptime(input(label + " UTC (YYYY-MM-DD HH:MM): "), FORMAT).replace(tzinfo=UTC)
                      for label in ("Start", "End (exclusive)")]
    else:
        hours = int(input("Replay how many hours before continuing live? (1-23): "))
        if not 1 <= hours <= 23:
            sys.exit("Use 1 to 23 hours.")
        start = datetime.now(UTC).replace(second=0, microsecond=0) - timedelta(hours=hours)
        end = None
    key = os.environ.get("DATABENTO_API_KEY") or getpass.getpass("Databento key (hidden): ")
    if not key:
        return
    run(db, key, mode, symbol, start, end)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("Disconnected.")
    except Exception:
        sys.exit("Stopped. Check your plan, contract, available UTC range and connection. No automatic retry.")
