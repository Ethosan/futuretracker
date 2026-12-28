"""Offline tests. Run from the repo with python -B -m unittest discover -s test -p test_floe_databento.py."""
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch

from scripts.floe_databento import minute_record, run


class DataTest(unittest.TestCase):
    def setUp(self):
        self.db = Mock()
        self.start = datetime(2026, 12, 28, 16, 6, tzinfo=timezone.utc)
        self.end = self.start + timedelta(minutes=30)
        self.db.Historical.return_value.metadata.get_cost.return_value = 0.001

    def test_fixed_point_prices(self):
        bar = SimpleNamespace(ts_event=int(self.start.timestamp()) * 10**9, open=100000000000,
                              high=101250000000, low=99000000000, close=101000000000)
        self.assertEqual(minute_record(bar), ["2026-12-28T16:06:00+00:00", 100, 101.25, 99, 101])
        bar.ts_event += 1
        with self.assertRaises(ValueError):
            minute_record(bar)

    @patch("builtins.input", return_value="")
    def test_no_consent(self, _):
        run(self.db, "fixture", "history", "MNQH7", self.start, self.end)
        self.db.Historical.return_value.timeseries.get_range.assert_not_called()
        run(self.db, "fixture", "live", "MNQH7", self.start)
        self.db.Live.assert_not_called()

    @patch("builtins.input", return_value="connect")
    @patch("scripts.floe_databento.write_bars", side_effect=KeyboardInterrupt)
    def test_live_stops(self, *_):
        with self.assertRaises(KeyboardInterrupt):
            run(self.db, "fixture", "live", "MNQH7", self.start)
        live = self.db.Live.return_value
        live.subscribe.assert_called_once_with(dataset="GLBX.MDP3", schema="ohlcv-1m",
                                               symbols="MNQH7", stype_in="raw_symbol", start=self.start)
        live.stop.assert_called_once()

    @patch("builtins.input", return_value="download")
    @patch("scripts.floe_databento.write_bars")
    def test_same_request_as_quote(self, *_):
        run(self.db, "fixture", "history", "MNQH7", self.start, self.end)
        client = self.db.Historical.return_value
        self.assertEqual(client.metadata.get_cost.call_args, client.timeseries.get_range.call_args)
