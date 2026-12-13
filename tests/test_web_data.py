import csv
import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import Mock, patch

import requests

from tools.build_web_data import export_data
from tools.collect_snapshot import TAIPEI, allowed_feed, append_reading, collect, main


class WebDataTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.logs = self.directory / "logs"
        self.logs.mkdir()

    def write_csv(self, rows, fields=("timestamp", "count")):
        path = self.logs / "gym_count_2026-12-01.csv"
        with path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle)
            writer.writerow(fields)
            writer.writerows(rows)
        return path

    def test_export_only_valid_deduplicated_public_records(self):
        self.write_csv([['2026-12-01 09:00:01', '0'], ['2026-12-01 09:00:01', '10'], ['2026-12-01 09:01:01', '-1'], ['2026-12-01 09:02:01', '12.5'], ['2026-12-02 09:00:01', '20']])
        result = export_data(self.logs, self.directory / 'out')
        self.assertEqual(result['total_samples'], 1)
        self.assertEqual(result['rejected_rows'], 3)
        day = json.loads((self.directory / 'out/days/2026-12-01.json').read_text())
        self.assertEqual(day['points'], [[32401, 10]])
        self.assertEqual(result['timezone'], 'Asia/Taipei')

    def test_unexpected_columns_are_rejected_not_published(self):
        self.write_csv([], ('timestamp', 'count', 'private_note'))
        with self.assertRaises(ValueError):
            export_data(self.logs, self.directory / 'out')

    def test_empty_archive_is_an_error(self):
        with self.assertRaises(ValueError):
            export_data(self.logs, self.directory / 'out')

    def test_live_metadata_is_small_and_independent_of_daily_archive(self):
        self.write_csv([['2026-12-01 09:00:01', '25']])
        latest = {'status': 'valid', 'count': 25, 'captured_at': '2026-12-01T09:00:01+08:00', 'csv_url': 'https://docs.google.com/spreadsheets/d/e/test/pub?output=csv'}
        (self.logs / 'live_status.json').write_text(json.dumps(latest), encoding='utf-8')
        export_data(self.logs, self.directory / 'out')
        live = json.loads((self.directory / 'out/live.json').read_text(encoding='utf-8'))
        self.assertEqual(live, latest)
        self.assertNotIn('days', live)

    def test_append_is_idempotent_within_a_minute(self):
        now = datetime(2026, 12, 1, 9, 0, tzinfo=TAIPEI)
        self.assertTrue(append_reading(self.logs, now, 0))
        self.assertFalse(append_reading(self.logs, now.replace(second=40), 10))

    def test_primary_backup_and_retry_share_half_hour_slots(self):
        now = datetime(2026, 12, 1, 9, 3, tzinfo=TAIPEI)
        self.assertTrue(append_reading(self.logs, now, 21, 30))
        self.assertFalse(append_reading(self.logs, now.replace(minute=13), 24, 30))
        self.assertFalse(append_reading(self.logs, now.replace(minute=29), 25, 30))
        self.assertTrue(append_reading(self.logs, now.replace(minute=33), 28, 30))
        self.assertFalse(append_reading(self.logs, now.replace(minute=43), 31, 30))
        self.assertTrue(append_reading(self.logs, now.replace(hour=10), 35, 30))
        with next(self.logs.glob('*.csv')).open(encoding='utf-8', newline='') as handle:
            rows = list(csv.DictReader(handle))
        self.assertEqual([int(row['count']) for row in rows], [21, 28, 35])

    def test_deduplication_does_not_skip_the_next_date(self):
        now = datetime(2026, 12, 1, 9, 3, tzinfo=TAIPEI)
        self.assertTrue(append_reading(self.logs, now, 20, 30))
        self.assertTrue(append_reading(self.logs, now.replace(day=2), 30, 30))

    def test_cli_reports_source_failure_instead_of_a_successful_run(self):
        with patch('sys.argv', ['collect_snapshot.py']), patch('builtins.print'), patch('tools.collect_snapshot.collect') as snapshot:
            snapshot.return_value = {'status':'offline', 'captured_at':'2026-12-01T09:03:00+08:00', 'count':None, 'recorded':False}
            with self.assertRaises(SystemExit) as failure:
                main()
            self.assertEqual(failure.exception.code, 1)
            snapshot.assert_called_once_with(Path(__file__).resolve().parents[1] / 'gym_count', interval_minutes=30)

    def test_no_record_outside_hours(self):
        session = Mock()
        result = collect(self.logs, session, datetime(2026, 12, 1, 22, 0, tzinfo=TAIPEI))
        self.assertEqual(result['status'], 'closed')
        session.get.assert_not_called()
        self.assertEqual(list(self.logs.glob('*.csv')), [])

    def test_tls_failure_does_not_create_zero_reading(self):
        session = Mock()
        session.get.side_effect = requests.exceptions.SSLError('expired')
        result = collect(self.logs, session, datetime(2026, 12, 1, 10, 0, tzinfo=TAIPEI))
        self.assertEqual(result['status'], 'source_tls_error')
        self.assertIsNone(result['count'])
        self.assertEqual(list(self.logs.glob('*.csv')), [])

    def test_cached_secure_feed_survives_wrapper_outage(self):
        url = 'https://docs.google.com/spreadsheets/d/e/test/pub?output=csv'
        (self.logs / 'live_status.json').write_text(json.dumps({'csv_url': url}))
        response = Mock(text='重訓室,32')
        session = Mock()
        session.get.side_effect = [requests.exceptions.SSLError('expired'), response]
        result = collect(self.logs, session, datetime(2026, 12, 1, 10, 0, tzinfo=TAIPEI))
        self.assertEqual(result['status'], 'valid')
        self.assertEqual(result['count'], 32)
        self.assertEqual(len(list(self.logs.glob('*.csv'))), 1)

    def test_feed_url_allowlist(self):
        self.assertFalse(allowed_feed('http://docs.google.com/spreadsheets/d/e/test/pub'))
        self.assertFalse(allowed_feed('https://docs.google.com.attacker.example/spreadsheets/d/e/test/pub'))
        self.assertTrue(allowed_feed('https://docs.google.com/spreadsheets/d/e/test/pub?output=csv'))

    def test_verified_config_feed_is_used_without_prior_snapshot(self):
        response = Mock(text='重訓室,0')
        session = Mock()
        session.get.side_effect = [requests.exceptions.SSLError('expired'), response]
        result = collect(self.logs, session, datetime(2026, 12, 1, 10, 0, tzinfo=TAIPEI))
        self.assertEqual(result['status'], 'valid')
        self.assertEqual(result['count'], 0)
        self.assertIn('previously published', result['source_warning'])
        self.assertTrue(allowed_feed(result['csv_url']))


if __name__ == '__main__':
    unittest.main()
