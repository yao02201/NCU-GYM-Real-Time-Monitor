import unittest

import pandas as pd

from gym_dashboard import GymDashboard, filter_date_range, filter_open_hours
from matplotlib.figure import Figure


class GymDashboardDataTests(unittest.TestCase):
    def setUp(self):
        self.logs = pd.DataFrame(
            {
                "timestamp": pd.to_datetime(
                    [
                        "2026-10-20 08:59:00",
                        "2026-10-20 09:00:00",
                        "2026-10-20 20:49:00",
                        "2026-10-20 20:50:00",
                        "2026-10-21 10:00:00",
                    ]
                ),
                "count": [1, 2, 3, 4, 5],
            }
        )

    def test_date_range_is_inclusive_of_end_date(self):
        selected = filter_date_range(self.logs, "2026-10-21", "2026-10-21")
        self.assertEqual(selected["count"].tolist(), [5])

    def test_open_hours_exclude_closing_time(self):
        selected = filter_open_hours(self.logs)
        self.assertEqual(selected["count"].tolist(), [2, 3, 5])

    def test_invalid_date_range_is_rejected(self):
        with self.assertRaises(ValueError):
            filter_date_range(self.logs, "2026-10-22", "2026-10-20")

    def test_removed_intervals_do_not_get_connected_by_a_line(self):
        dashboard = GymDashboard.__new__(GymDashboard)
        dashboard.axis = Figure().subplots()
        curve = pd.DataFrame({'minute': [540, 541, 600, 601], 'count': [20, 21, 24, 25]})
        dashboard._plot_gapped_curve(curve, 6.5, 'Day')
        self.assertEqual(len(dashboard.axis.lines), 2)
        self.assertEqual(dashboard.axis.lines[0].get_color(), dashboard.axis.lines[1].get_color())
        self.assertEqual(dashboard.axis.lines[1].get_label(), '_nolegend_')


if __name__ == "__main__":
    unittest.main()
