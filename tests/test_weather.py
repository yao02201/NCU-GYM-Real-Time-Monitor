import unittest
from datetime import datetime
from tools.update_weather import CatalogLinks, campus_periods, normalize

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

class CampusTest(unittest.TestCase):
    def test_campus_groups_three_hours_and_handles_new_year(self):
        html = """<th id="PC3_D1">12/31<br>星期四</th><th id="PC3_D2">01/01</th>
        <th id="PC3_D1H21">21:00</th><th id="PC3_D1H22">22:00</th><th id="PC3_D1H23">23:00</th>
        <th id="PC3_D2H00">00:00</th>
        <td headers="PC3_T PC3_D1 PC3_D1H21"><span class="tem-C">20</span><span class="tem-F">68</span></td>
        <td headers="PC3_T PC3_D1 PC3_D1H22"><span class="tem-C">19</span></td>
        <td headers="PC3_T PC3_D1 PC3_D1H23"><span class="tem-C">18</span></td>
        <td headers="PC3_T PC3_D2 PC3_D2H00"><span class="tem-C">17</span></td>
        <td headers="PC3_Po PC3_D1 PC3_D1H21 PC3_D1H22 PC3_D1H23">0%</td>
        <td headers="PC3_Wx PC3_D1 PC3_D1H21 PC3_D1H22 PC3_D1H23"><img src="/night/07.svg" title="陰"></td>
        <td headers="PC3_Wx PC3_D2 PC3_D2H00"><img src="/night/07.svg" title="陰"></td>"""
        out = campus_periods(html, datetime.fromisoformat("2026-12-31T21:04:00+08:00"))
        self.assertEqual(out["location"], "中央大學")
        first, second = out["periods"]
        self.assertEqual((first["minTemp"],first["maxTemp"],first["rain"]),(18,20,0))
        self.assertEqual(first["end"],"2027-01-01T00:00:00+08:00")
        self.assertIsNone(second["minTemp"])
        with self.assertRaises(ValueError):
            campus_periods(html,datetime.fromisoformat("2027-01-01T04:00:00+08:00"))
