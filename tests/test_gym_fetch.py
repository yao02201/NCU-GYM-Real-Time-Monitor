import json
import unittest
from unittest.mock import Mock, call, patch

import requests

import gym


FEED = "https://docs.google.com/spreadsheets/d/e/verified/pub?output=csv"
OLD_FEED = "https://docs.google.com/spreadsheets/d/e/old/pub?output=csv"
NEW_FEED = "https://docs.google.com/spreadsheets/d/e/new/pub?output=csv&gid=0&range=A1%3AB10"
PAGE = '<iframe src="https://docs.google.com/spreadsheets/d/e/new/pubhtml"></iframe>'


def response(text):
    return Mock(text=text, content=text.encode("utf-8-sig"))


class GymFetchTests(unittest.TestCase):
    def setUp(self):
        state_patch = patch.dict(gym.state, {"csv_url": None})
        state_patch.start()
        self.addCleanup(state_patch.stop)
        config_patch = patch.object(gym, "FEED_CONFIG_PATH")
        self.config = config_patch.start()
        self.addCleanup(config_patch.stop)
        self.config.read_text.return_value = json.dumps({"csv_url": FEED})
        request_patch = patch.object(gym.requests, "get")
        self.get = request_patch.start()
        self.addCleanup(request_patch.stop)
        print_patch = patch("builtins.print")
        print_patch.start()
        self.addCleanup(print_patch.stop)

    def assert_urls(self, *urls):
        self.assertEqual(self.get.call_args_list, [
            call(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=10)
            for url in urls
        ])

    def test_cold_start_reads_verified_feed_without_official_wrapper(self):
        self.get.return_value = response("重訓室,32\n")

        reading = gym.fetch_count()

        self.assertEqual(reading, gym.OccupancyReading(gym.OccupancyStatus.VALID, 32))
        self.assertEqual(gym.state["csv_url"], FEED)
        self.assert_urls(FEED)

    def test_cached_working_feed_has_priority(self):
        gym.state["csv_url"] = NEW_FEED
        self.get.return_value = response("重訓室,40\n")

        self.assertEqual(gym.fetch_count().count, 40)
        self.assert_urls(NEW_FEED)

    def test_stale_cached_feed_falls_back_to_verified_config(self):
        gym.state["csv_url"] = OLD_FEED
        self.get.side_effect = [requests.HTTPError("404"), response("重訓室,25\n")]

        self.assertEqual(gym.fetch_count().count, 25)
        self.assertEqual(gym.state["csv_url"], FEED)
        self.assert_urls(OLD_FEED, FEED)

    def test_failed_feed_is_rediscovered_from_official_page(self):
        gym.state["csv_url"] = FEED
        self.get.side_effect = [
            requests.HTTPError("404"), response(PAGE), response("重訓室,27\n"),
        ]

        self.assertEqual(gym.fetch_count().count, 27)
        self.assertEqual(gym.state["csv_url"], NEW_FEED)
        self.assert_urls(FEED, gym.PAGE_URL, NEW_FEED)

    def test_transient_outage_keeps_endpoint_and_recovers_on_next_refresh(self):
        gym.state["csv_url"] = FEED
        self.get.side_effect = [
            requests.ConnectionError("network down"),
            requests.Timeout("wrapper timeout"), response("重訓室,18\n"),
        ]

        failed = gym.fetch_count()
        self.assertEqual(failed.status, gym.OccupancyStatus.OFFLINE)
        self.assertIsNone(failed.count)
        self.assertEqual(gym.state["csv_url"], FEED)
        self.assertEqual(gym.fetch_count().count, 18)
        self.assert_urls(FEED, gym.PAGE_URL, FEED)

    def test_explicit_na_is_not_zero_and_does_not_try_other_sources(self):
        self.get.return_value = response("重訓室,N/A\n")

        reading = gym.fetch_count()

        self.assertEqual(reading.status, gym.OccupancyStatus.UNAVAILABLE)
        self.assertIsNone(reading.count)
        self.assertEqual(gym.state["csv_url"], FEED)
        self.assert_urls(FEED)

    def test_actual_zero_is_a_valid_reading(self):
        self.get.return_value = response("重訓室,0\n")
        self.assertEqual(gym.fetch_count(), gym.OccupancyReading(gym.OccupancyStatus.VALID, 0))

    def test_malformed_feed_is_data_error_even_if_wrapper_times_out(self):
        self.get.side_effect = [response("重訓室,unknown\n"), requests.Timeout("timeout")]

        reading = gym.fetch_count()

        self.assertEqual(reading.status, gym.OccupancyStatus.DATA_ERROR)
        self.assertIsNone(reading.count)
        self.assert_urls(FEED, gym.PAGE_URL)

    def test_missing_or_malformed_config_still_allows_official_discovery(self):
        for value in (FileNotFoundError(), "broken JSON", "[]", '{"csv_url": 123}'):
            with self.subTest(value=value):
                gym.state["csv_url"] = None
                self.get.reset_mock()
                self.get.side_effect = [response(PAGE), response("重訓室,22\n")]
                self.config.read_text.side_effect = value if isinstance(value, Exception) else None
                self.config.read_text.return_value = value

                self.assertEqual(gym.fetch_count().count, 22)
                self.assert_urls(gym.PAGE_URL, NEW_FEED)

    def test_untrusted_sources_are_never_requested(self):
        gym.state["csv_url"] = "http://docs.google.com/spreadsheets/d/e/old/pub"
        self.config.read_text.return_value = json.dumps({
            "csv_url": "https://docs.google.com.attacker.example/spreadsheets/d/e/test/pub",
        })
        self.get.return_value = response(
            '<iframe src="https://attacker.example/docs.google.com/spreadsheets/d/e/test/pubhtml"></iframe>'
        )

        reading = gym.fetch_count()

        self.assertEqual(reading.status, gym.OccupancyStatus.DATA_ERROR)
        self.assertIsNone(reading.count)
        self.assert_urls(gym.PAGE_URL)

    def test_failed_rediscovery_does_not_replace_previous_endpoint(self):
        gym.state["csv_url"] = FEED
        self.get.side_effect = [
            requests.ConnectionError("down"), response(PAGE), response("not a count"),
        ]

        self.assertEqual(gym.fetch_count().status, gym.OccupancyStatus.DATA_ERROR)
        self.assertEqual(gym.state["csv_url"], FEED)

    def test_failed_source_is_not_requested_twice_in_one_refresh(self):
        gym.state["csv_url"] = FEED
        page = '<iframe src="' + FEED.replace("/pub?output=csv", "/pubhtml?range=A1:B10&gid=0") + '"></iframe>'
        # Use the canonical URL produced by discovery for both cached/configured sources.
        canonical = gym.build_csv_url(page)
        gym.state["csv_url"] = canonical
        self.config.read_text.return_value = json.dumps({"csv_url": canonical})
        self.get.side_effect = [requests.HTTPError("503"), response(page)]

        self.assertEqual(gym.fetch_count().status, gym.OccupancyStatus.OFFLINE)
        self.assert_urls(canonical, gym.PAGE_URL)


if __name__ == "__main__":
    unittest.main()
