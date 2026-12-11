import unittest
from datetime import datetime
from tools.update_weather import CatalogLinks, normalize

def payload():
    t0, t1 = "2026-12-11T18:00:00+08:00", "2026-12-11T21:00:00+08:00"
    interval = {"StartTime":t0,"EndTime":t1}
    fields = [
        {"ElementName":"溫度","Time":[{"DataTime":t0,"ElementValue":[{"Temperature":"19"}]}]},
        {"ElementName":"3小時降雨機率","Time":[{**interval,"ElementValue":[{"ProbabilityOfPrecipitation":"0"}]}]},
        {"ElementName":"天氣現象","Time":[{**interval,"ElementValue":[{"Weather":"陰","WeatherCode":"07"}]}]},
    ]
    return {"records":{"Locations":[{"Location":[
        {"LocationName":"桃園區","Geocode":"68000010","WeatherElement":[]},
        {"LocationName":"中壢區","Geocode":"68000020","WeatherElement":fields}
    ]}]}}

class WeatherTest(unittest.TestCase):
    def test_selects_district_and_matches_periods(self):
        got = normalize(payload(),datetime.fromisoformat("2026-12-11T17:44:00+08:00"))
        self.assertEqual(got["location"],"中壢區")
        self.assertEqual((got["periods"][0]["temp"],got["periods"][0]["rain"],got["periods"][0]["code"]),(19,0,7))

    def test_only_actual_hourly_points_use_hourly_slots(self):
        data = payload()
        series = data["records"]["Locations"][0]["Location"][1]["WeatherElement"][0]["Time"]
        for hour in (19, 20, 23):
            series.append({"DataTime":f"2026-12-11T{hour}:00:00+08:00","ElementValue":[{"Temperature":"18"}]})
        out = normalize(data,datetime.fromisoformat("2026-12-11T17:44:00+08:00"))
        self.assertEqual([r["at"][11:13] for r in out["hours"]], ["18","19","20"])

    def test_expired_forecast_is_not_published(self):
        with self.assertRaises(ValueError):
            normalize(payload(),datetime.fromisoformat("2026-12-11T21:00:00+08:00"))

    def test_only_the_published_cwa_api_can_be_selected(self):
        parser = CatalogLinks()
        parser.feed('<a href="https://example.org/api/v1/rest/datastore/F-D0047-005?Authorization=foo">Bad</a>')
        self.assertIsNone(parser.api)
        parser.feed('<a href="https://opendata.cwa.gov.tw/api/v1/rest/datastore/F-D0047-005?Authorization=example">Good</a>')
        self.assertTrue(parser.api.endswith("?Authorization=example"))
