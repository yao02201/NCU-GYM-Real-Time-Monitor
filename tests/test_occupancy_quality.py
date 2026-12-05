import unittest
from datetime import datetime, timedelta

import pandas as pd

from occupancy_quality import stagnant_intervals
from gym_analysis import build_daily_windows, exclude_stagnant_logs


class OccupancyQualityTests(unittest.TestCase):
    def test_one_full_hour_with_range_below_three_is_flagged(self):
        points = [(i * 60, 2 + i % 3) for i in range(61)]
        self.assertEqual(stagnant_intervals(points), [(0, 3600)])

    def test_exactly_three_people_variation_is_not_flagged(self):
        self.assertFalse(stagnant_intervals([(i * 60, 2 + (i % 2) * 3) for i in range(121)]))

    def test_requires_sixty_elapsed_minutes_not_just_sixty_samples(self):
        self.assertFalse(stagnant_intervals([(i * 60, 3) for i in range(60)]))

    def test_missing_data_breaks_continuity(self):
        points = [(i * 60, 3) for i in range(121) if i < 50 or i > 70]
        self.assertFalse(stagnant_intervals(points))

    def test_five_minute_snapshots_need_a_whole_hour(self):
        self.assertEqual(stagnant_intervals([(i * 300, 3) for i in range(13)]), [(0, 3600)])

    def test_exclusion_does_not_modify_original_or_include_off_hours(self):
        start = datetime(2026, 12, 1, 9)
        logs = pd.DataFrame({'timestamp': [start + timedelta(minutes=i) for i in range(121)], 'count': [3] * 121})
        original = logs.copy()
        cleaned, intervals = exclude_stagnant_logs(logs)
        self.assertTrue(cleaned.empty)
        self.assertEqual(len(intervals), 1)
        pd.testing.assert_frame_equal(logs, original)
        self.assertTrue(build_daily_windows(logs).empty)
        self.assertFalse(build_daily_windows(logs, exclude_stagnant=False).empty)


if __name__ == '__main__':
    unittest.main()
