"""Publish only the Zhongli forecast, never the CWA authorization."""
import json
import os
import subprocess
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, build_opener

CATALOG = "https://data.gov.tw/dataset/9265"
HOST = "opendata.cwa.gov.tw"
API_PATH = "/api/v1/rest/datastore/F-D0047-005"
OUTPUT = Path("web/data/zhongli-forecast.json")
TAIPEI = timezone(timedelta(hours=8))

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

def fetch(url, max_bytes):
    with build_opener(NoRedirect).open(url, timeout=12) as response:
        data = response.read(max_bytes + 1)
        if len(data) > max_bytes:
            raise ValueError("Response too large")
        return data

class CatalogLinks(HTMLParser):
    def __init__(self):
        super().__init__()
        self.api = None

    def handle_starttag(self, tag, attrs):
        href = dict(attrs).get("href") or ""
        if tag != "a" or not href.startswith("https://" + HOST + API_PATH + "?"):
            return
        parts = urlsplit(href)
        if parts.netloc == HOST and parts.path == API_PATH and parts.query.startswith("Authorization="):
            self.api = href

def read_forecast(key):
    if key:
        url = "https://" + HOST + API_PATH + "?" + urlencode({"Authorization":key})
    else:
        # Public, low-volume API resource advertised by the government catalog.
        # Resolve the listed URL at run time rather than copying its access string.
        catalog = CatalogLinks()
        page = subprocess.run(["curl","-fsS","--max-time","12","--retry","1","--retry-max-time","18","--max-filesize","2500000",CATALOG],
                              check=True, capture_output=True).stdout
        catalog.feed(page.decode("utf-8"))
        if not catalog.api:
            raise ValueError("Missing API resource in catalog")
        url = catalog.api
    return json.loads(fetch(url, 4_000_000))

def number(value, minimum, maximum):
    try:
        value = int(value)
        return value if minimum <= value <= maximum else None
    except (ValueError, TypeError):
        return None

def stamp(value):
    date = datetime.fromisoformat(value)
    if date.utcoffset() is None:
        raise ValueError("Forecast time has no UTC offset")
    return date.astimezone(TAIPEI)

def normalize(payload, now=None):
    now = now or datetime.now(timezone.utc)
    groups = payload.get("records", {}).get("Locations", [])
    zhongli = next((place for group in groups for place in group.get("Location", [])
                    if place.get("LocationName") == "中壢區" and str(place.get("Geocode")) == "68000020"), None)
    if not zhongli:
        raise ValueError("Zhongli missing from CWA product")
    fields = {e["ElementName"]:e.get("Time", []) for e in zhongli["WeatherElement"]}
    temperatures = {}
    rain = {}
    for entry in fields.get("溫度", []):
        if entry.get("ElementValue") and entry.get("DataTime"):
            temperatures[stamp(entry["DataTime"])] = number(entry["ElementValue"][0].get("Temperature"), -30, 60)
    for entry in fields.get("3小時降雨機率", []):
        if entry.get("ElementValue"):
            interval = stamp(entry["StartTime"]), stamp(entry["EndTime"])
            rain[interval] = number(entry["ElementValue"][0].get("ProbabilityOfPrecipitation"), 0, 100)
    # Keep only actual hourly source values. The later part of the same
    # temperature series shifts to 3-hour steps; never fill those gaps.
    time_steps = sorted(temperatures)
    one_hour = timedelta(hours=1)
    hours = []
    for i, at in enumerate(time_steps):
        prior = i > 0 and at - time_steps[i - 1] == one_hour
        following = i + 1 < len(time_steps) and time_steps[i + 1] - at == one_hour
        if (prior or following) and at + one_hour > now and temperatures[at] is not None:
            hours.append({"at":at.isoformat(), "temp":temperatures[at]})
    periods = []
    for entry in fields.get("天氣現象", []):
        if not entry.get("ElementValue"):
            continue
        start, end = stamp(entry["StartTime"]), stamp(entry["EndTime"])
        value = entry["ElementValue"][0]
        weather = str(value.get("Weather") or "").strip()
        if not weather or weather == "-" or end <= now or start >= end:
            continue
        periods.append({"start":start.isoformat(), "end":end.isoformat(), "temp":temperatures.get(start),
                        "rain":rain.get((start,end)), "weather":weather, "code":number(value.get("WeatherCode"), 1, 99)})
    periods.sort(key=lambda row: row["start"])
    if not periods or stamp(periods[0]["start"]) > now + timedelta(hours=8):
        raise ValueError("No near-term Zhongli forecast")
    return {"location":"中壢區", "source":"CWA F-D0047-005", "hours":hours, "periods":periods}

def main():
    fresh = False
    try:
        payload = normalize(read_forecast(os.environ.get("CWA_API_KEY", "").strip()))
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        temp = OUTPUT.with_suffix(".tmp")
        temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",",":")) + "\n", encoding="utf-8")
        temp.replace(OUTPUT)
        print(f"Published {len(payload['periods'])} Zhongli forecast periods")
        fresh = True
    except (OSError, KeyError, ValueError, TypeError, AttributeError, subprocess.SubprocessError) as error:
        # Do not echo remote errors/URLs; even errors may contain the API key.
        print(f"Weather unavailable ({type(error).__name__}); leaving any cached forecast intact")
    if path := os.environ.get("GITHUB_OUTPUT"):
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(f"fresh={str(fresh).lower()}\n")

if __name__ == "__main__":
    main()
