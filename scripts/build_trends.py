#!/usr/bin/env python3
"""Build source-backed GitHub repository history from daily radar snapshots.

This module does not call external APIs. It only compares observations already
stored by the daily collector and never interpolates missing dates.
"""
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

RETENTION_DAYS = 90
WINDOWS = {"7d": 7, "30d": 30}
UTC = timezone.utc
DATE_RE = re.compile(r"^\\d{4}-\\d{2}-\\d{2}$")


def canonical_github_url(value):
    """Return a stable owner/repository URL, or None for non-GitHub sources."""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = urlsplit(value.strip())
    except ValueError:
        return None
    if (parsed.hostname or "").lower() != "github.com":
        return None
    parts = [part for part in parsed.path.strip("/").split("/") if part]
    if len(parts) != 2:
        return None
    owner, repository = parts
    repository = repository.removesuffix(".git")
    if not owner or not repository:
        return None
    return f"https://github.com/{owner.lower()}/{repository.lower()}"


def optional_count(value):
    """Accept non-negative integer metrics, while rejecting booleans and junk."""
    if isinstance(value, bool) or value is None:
        return None
    try:
        parsed = int(value)
    except (TypeError, ValueError, OverflowError):
        return None
    if parsed < 0 or (isinstance(value, float) and not value.is_integer()):
        return None
    return parsed


def load_snapshot_files(snapshots_dir):
    """Load valid date-named snapshot documents in ascending date order."""
    directory = Path(snapshots_dir)
    snapshots = []
    if not directory.exists():
        return snapshots

    for path in sorted(directory.glob("*.json")):
        if not DATE_RE.fullmatch(path.stem):
            continue
        try:
            snapshot_date = date.fromisoformat(path.stem)
            payload = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError):
            continue
        if not isinstance(payload, dict) or not isinstance(payload.get("items"), list):
            continue
        snapshots.append((snapshot_date, payload["items"]))

    snapshots.sort(key=lambda entry: entry[0])
    return snapshots


def metric_change(baseline_value, latest_value):
    if baseline_value is None or latest_value is None:
        return None
    return {
        "start": baseline_value,
        "end": latest_value,
        "delta": latest_value - baseline_value,
    }


def compare_window(observations, days):
    """Compare latest observation with the newest actual observation >= days old."""
    if len(observations) < 2:
        return None

    latest = observations[-1]
    latest_date = date.fromisoformat(latest["date"])
    cutoff = latest_date - timedelta(days=days)
    baselines = [
        observation for observation in observations[:-1]
        if date.fromisoformat(observation["date"]) <= cutoff
    ]
    if not baselines:
        return None

    baseline = baselines[-1]
    baseline_date = date.fromisoformat(baseline["date"])
    stars = metric_change(baseline.get("stars"), latest.get("stars"))
    forks = metric_change(baseline.get("forks"), latest.get("forks"))
    if stars is None and forks is None:
        return None

    return {
        "from_date": baseline["date"],
        "to_date": latest["date"],
        "elapsed_days": (latest_date - baseline_date).days,
        "stars": stars,
        "forks": forks,
    }


def build_trends(snapshots_dir, generated_at=None):
    """Aggregate up to 90 days of GitHub star/fork observations."""
    snapshots = load_snapshot_files(snapshots_dir)
    if snapshots:
        latest_snapshot_date = snapshots[-1][0]
        cutoff_date = latest_snapshot_date - timedelta(days=RETENTION_DAYS - 1)
        snapshots = [entry for entry in snapshots if entry[0] >= cutoff_date]

    observations_by_url = {}
    snapshot_dates = []

    for snapshot_date, items in snapshots:
        date_text = snapshot_date.isoformat()
        snapshot_dates.append(date_text)
        for item in items:
            if not isinstance(item, dict):
                continue
            url = canonical_github_url(item.get("url"))
            if not url:
                continue
            stars = optional_count(item.get("stars"))
            forks = optional_count(item.get("forks"))
            if stars is None and forks is None:
                continue

            title = item.get("title")
            if not isinstance(title, str) or not title.strip():
                title = url.removeprefix("https://github.com/")
            observation = {"date": date_text, "stars": stars, "forks": forks}
            project_observations = observations_by_url.setdefault(
                url, {"title": title.strip(), "observations": {}}
            )
            project_observations["title"] = title.strip()
            previous = project_observations["observations"].get(date_text)
            if previous:
                observation = {
                    "date": date_text,
                    "stars": stars if stars is not None else previous.get("stars"),
                    "forks": forks if forks is not None else previous.get("forks"),
                }
            project_observations["observations"][date_text] = observation

    projects = []
    for url, entry in observations_by_url.items():
        observations = [
            entry["observations"][date_text]
            for date_text in sorted(entry["observations"])
        ]
        project = {
            "title": entry["title"],
            "url": url,
            "first_observed": observations[0]["date"],
            "latest_observed": observations[-1]["date"],
            "observations": observations,
            "change_7d": compare_window(observations, WINDOWS["7d"]),
            "change_30d": compare_window(observations, WINDOWS["30d"]),
        }
        projects.append(project)

    projects.sort(key=lambda project: (project["title"].casefold(), project["url"]))
    created_at = generated_at or datetime.now(UTC).isoformat()
    return {
        "schema_version": 1,
        "generated_at": created_at,
        "coverage": {
            "snapshot_days": len(snapshot_dates),
            "start_date": snapshot_dates[0] if snapshot_dates else None,
            "end_date": snapshot_dates[-1] if snapshot_dates else None,
            "retention_days": RETENTION_DAYS,
            "repositories_tracked": len(projects),
        },
        "minimum_window_days": WINDOWS,
        "projects": projects,
    }


def write_trends(snapshots_dir, output_path, generated_at=None):
    report = build_trends(snapshots_dir, generated_at=generated_at)
    destination = Path(output_path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\\n",
        encoding="utf-8",
    )
    return report


if __name__ == "__main__":
    output = write_trends("reports/snapshots", "reports/trends.json")
    coverage = output["coverage"]
    print(
        "Built reports/trends.json: "
        f"{coverage['repositories_tracked']} GitHub repositories, "
        f"{coverage['snapshot_days']} snapshot day(s)."
    )
