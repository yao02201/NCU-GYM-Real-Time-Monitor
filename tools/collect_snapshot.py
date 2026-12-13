"""Capture one official reading, without inventing historical or unavailable counts."""

from __future__ import annotations

import argparse
import csv
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from gym_core import PAGE_URL, GymCountUnavailable, build_csv_url, is_regular_open_time, parse_gym_count
from tools.build_web_data import write_json

TAIPEI = timezone(timedelta(hours=8))


def allowed_feed(url: str) -> bool:
    parsed = urlparse(url)
    return parsed.scheme == "https" and parsed.hostname == "docs.google.com" and parsed.path.startswith("/spreadsheets/") and "/pub" in parsed.path


def append_reading(data_dir: Path, now: datetime, count: int, interval_minutes: int = 1) -> bool:
    """Keep at most one observation per time slot across primary/backup retries."""
    if interval_minutes not in (1, 5, 10, 15, 30, 60):
        raise ValueError("Unsupported collection interval")
    data_dir.mkdir(parents=True, exist_ok=True)
    path = data_dir / f"gym_count_{now:%Y-%m-%d}.csv"
    stamp = now.strftime("%Y-%m-%d %H:%M:%S")
    if path.exists():
        with path.open(encoding="utf-8-sig", newline="") as handle:
            for row in csv.DictReader(handle):
                previous = row.get("timestamp", "")
                if (previous[:13] == stamp[:13] and previous[14:16].isdigit()
                        and int(previous[14:16]) // interval_minutes == now.minute // interval_minutes):
                    return False
    new = not path.exists() or path.stat().st_size == 0
    with path.open("a", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        if new:
            writer.writerow(["timestamp", "count"])
        writer.writerow([stamp, count])
    return True


def collect(data_dir: Path, session=None, now: datetime | None = None, interval_minutes: int = 1) -> dict:
    if session is None:
        session = requests.Session()
        retry = Retry(total=2, backoff_factor=1, status_forcelist=[429, 500, 502, 503, 504],
                      allowed_methods=["GET"], respect_retry_after_header=False)
        session.mount("https://", HTTPAdapter(max_retries=retry))
    now = (now or datetime.now(TAIPEI)).astimezone(TAIPEI)
    path = data_dir / "live_status.json"
    previous = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    config_path = ROOT / "gym_feed.json"
    config = json.loads(config_path.read_text(encoding="utf-8")) if config_path.exists() else {}
    feed_url = previous.get("csv_url") or config.get("csv_url")
    result = {"captured_at": now.isoformat(), "source": PAGE_URL, "csv_url": feed_url if feed_url and allowed_feed(feed_url) else None, "status": "closed", "count": None, "recorded": False, "interval_minutes": interval_minutes}
    if is_regular_open_time(now):
        try:
            # Reuse the last securely discovered published feed if the official
            # wrapper is unavailable; never disable TLS verification.
            try:
                page = session.get(PAGE_URL, timeout=20)
                page.raise_for_status()
                discovered = build_csv_url(page.text)
                if not allowed_feed(discovered):
                    raise ValueError("Untrusted published feed URL")
                result["csv_url"] = discovered
            except (requests.RequestException, ValueError):
                if not result["csv_url"]:
                    raise
                result["source_warning"] = "Official wrapper unavailable; using its previously published Google feed"
                result["feed_provenance"] = config.get("provenance")
            response = session.get(result["csv_url"], timeout=20)
            response.raise_for_status()
            response.encoding = "utf-8"
            count = parse_gym_count(response.text)
            result.update(status="valid", count=count)
            result["recorded"] = append_reading(data_dir, now, count, interval_minutes)
        except GymCountUnavailable:
            result["status"] = "unavailable"
        except requests.exceptions.SSLError:
            result["status"] = "source_tls_error"
        except requests.RequestException:
            result["status"] = "offline"
        except ValueError:
            result["status"] = "data_error"
    write_json(path, result)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "gym_count")
    parser.add_argument("--interval-minutes", type=int, choices=(1, 5, 10, 15, 30, 60), default=30)
    args = parser.parse_args()
    result = collect(args.data_dir, interval_minutes=args.interval_minutes)
    print(f"Official source: {result['status']} at {result['captured_at']}; count={result['count']}; recorded={result['recorded']}")
    if result["status"] not in {"valid", "closed", "unavailable"}:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
