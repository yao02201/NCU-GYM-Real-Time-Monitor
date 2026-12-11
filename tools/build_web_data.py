"""Export public timestamp/count logs to small, timezone-explicit daily JSON files."""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DAY_FILE = re.compile(r"gym_count_(\d{4}-\d{2}-\d{2})\.csv\Z")


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def export_data(data_dir: Path, output: Path) -> dict:
    days: dict[str, dict[int, int]] = defaultdict(dict)
    rejected = 0
    for path in sorted(data_dir.glob("gym_count_*.csv")):
        match = DAY_FILE.fullmatch(path.name)
        if not match:
            continue
        with path.open(encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames != ["timestamp", "count"]:
                raise ValueError(f"Unexpected columns in {path.name}; only timestamp,count may be published")
            for row in reader:
                try:
                    stamp = datetime.strptime(row["timestamp"], "%Y-%m-%d %H:%M:%S")
                    count = float(row["count"])
                    if stamp.date().isoformat() != match[1] or not math.isfinite(count) or not count.is_integer() or not 0 <= count <= 500:
                        raise ValueError("Invalid date or count")
                    second = stamp.hour * 3600 + stamp.minute * 60 + stamp.second
                    days[match[1]][second] = int(count)
                except (ValueError, TypeError, KeyError):
                    rejected += 1
    index = []
    for date, points in sorted(days.items()):
        ordered = sorted(points.items())
        write_json(output / "days" / f"{date}.json", {"date": date, "points": ordered})
        opening = [count for second, count in ordered if 32400 <= second < 75000]
        index.append({"date": date, "samples": len(ordered), "opening_samples": len(opening), "mean": round(sum(opening) / len(opening), 2) if opening else None})
    if not index:
        raise ValueError("No valid public readings found")
    latest_path = data_dir / "live_status.json"
    latest = json.loads(latest_path.read_text(encoding="utf-8")) if latest_path.exists() else {"status": "not_collected", "count": None}
    manifest = {"version": 1, "timezone": "Asia/Taipei", "generated_at": datetime.now(timezone.utc).isoformat(), "days": index, "total_samples": sum(day["samples"] for day in index), "rejected_rows": rejected, "latest": latest}
    write_json(output / "manifest.json", manifest)
    # Keep first-paint live counts independent of the much larger archive index.
    write_json(output / "live.json", latest)
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=ROOT / "gym_count")
    parser.add_argument("--output", type=Path, default=ROOT / "web" / "data")
    args = parser.parse_args()
    manifest = export_data(args.data_dir, args.output)
    print(f"Exported {len(manifest['days'])} days / {manifest['total_samples']:,} readings; rejected {manifest['rejected_rows']} invalid rows")


if __name__ == "__main__":
    main()
