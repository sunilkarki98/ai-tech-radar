#!/usr/bin/env python3
"""Collect public AI/developer discoveries without paid APIs or API keys."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import html
import json
import os
import re

UTC = timezone.utc
NOW = datetime.now(UTC)
HEADERS = {
    "User-Agent": "ai-tech-radar/1.0 (personal open-source project)",
    "Accept": "application/vnd.github+json",
}
# GitHub Actions provides this short-lived token automatically.
# Local runs remain anonymous unless GITHUB_TOKEN is set in the environment.
if os.environ.get("GITHUB_TOKEN"):
    HEADERS["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
TIMEOUT = 20


def get_json(url):
    req = Request(url, headers=HEADERS)
    with urlopen(req, timeout=TIMEOUT) as response:
        return json.loads(response.read().decode("utf-8"))


def clean(value, limit=260):
    value = html.unescape(re.sub(r"<[^>]+>", " ", str(value or "")))
    value = re.sub(r"\\s+", " ", value).strip()
    return value[:limit] + ("…" if len(value) > limit else "")


def repo_signal_score(item):
    """Transparent repository signals; this is not an AI quality judgement."""
    score = 0
    signals = []

    pushed = item.get("pushed_at")
    try:
        days_since_push = (NOW - datetime.fromisoformat(
            pushed.replace("Z", "+00:00")
        )).days
    except (AttributeError, ValueError):
        days_since_push = 9999

    if days_since_push <= 1:
        score += 30
        signals.append("updated within 1 day")
    elif days_since_push <= 7:
        score += 25
        signals.append("updated within 7 days")
    elif days_since_push <= 30:
        score += 18
        signals.append("updated within 30 days")
    elif days_since_push <= 90:
        score += 9
        signals.append("updated within 90 days")

    stars = item.get("stargazers_count", 0)
    if stars >= 100000:
        score += 25
    elif stars >= 10000:
        score += 21
    elif stars >= 1000:
        score += 16
    elif stars >= 100:
        score += 11
    elif stars >= 10:
        score += 6
    if stars >= 100:
        signals.append(f"{stars:,} stars")

    forks = item.get("forks_count", 0)
    if forks >= 5000:
        score += 15
    elif forks >= 1000:
        score += 12
    elif forks >= 100:
        score += 8
    elif forks >= 10:
        score += 4
    if forks >= 10:
        signals.append(f"{forks:,} forks")

    if item.get("license"):
        score += 10
        signals.append("license detected")
    if item.get("topics"):
        score += 10
        signals.append("repository topics listed")
    if item.get("description") and len(item["description"]) >= 40:
        score += 10
        signals.append("project description provided")

    if item.get("archived") or item.get("disabled"):
        score = max(0, score - 20)
        signals.append("archived or disabled (-20)")

    return min(score, 100), signals


def github_repos(query, sort="stars", limit=8):
    params = urlencode({
        "q": query,
        "sort": sort,
        "order": "desc",
        "per_page": limit,
    })
    data = get_json("https://api.github.com/search/repositories?" + params)
    results = []
    for item in data.get("items", []):
        created = (item.get("created_at") or "")[:10]
        updated = (item.get("pushed_at") or "")[:10]
        score, signals = repo_signal_score(item)
        results.append({
            "title": item["full_name"],
            "url": item["html_url"],
            "description": clean(item.get("description")) or "No description provided.",
            "meta": (
                f"Radar signals {score}/100 · "
                f"★ {item.get('stargazers_count', 0):,} · "
                f"{item.get('language') or 'language not listed'} · "
                f"created {created or 'unknown'} · updated {updated or 'unknown'}"
            ),
            "signals": signals,
        })
    return results


def new_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai created:>={since} stars:>5", sort="stars")


def established_ai_repos():
    # Older, widely adopted projects are included even when they are not new.
    return github_repos("topic:ai stars:>1000", sort="stars")


def recently_active_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>20", sort="updated")


def rising_ai_repos():
    since = (NOW - timedelta(days=7)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>50", sort="stars")


def hacker_news():
    params = urlencode({
        "tags": "story",
        "numericFilters": "created_at_i>" + str(int((NOW - timedelta(hours=24)).timestamp())),
        "query": "AI OR LLM OR agent OR open source",
        "hitsPerPage": 12,
    })
    data = get_json("https://hn.algolia.com/api/v1/search_by_date?" + params)
    results = []
    for item in data.get("hits", []):
        url = item.get("url") or f"https://news.ycombinator.com/item?id={item.get('objectID')}"
        results.append({
            "title": clean(item.get("title"), 180),
            "url": url,
            "description": clean(item.get("story_text") or item.get("title")),
            "meta": f"▲ {item.get('points') or 0} points · {item.get('num_comments') or 0} comments",
        })
    return results


def huggingface_spaces():
    data = get_json("https://huggingface.co/api/spaces?" + urlencode({
        "sort": "likes", "direction": "-1", "limit": 40,
    }))
    cutoff = NOW - timedelta(days=7)
    results = []
    for item in data:
        updated = item.get("lastModified")
        try:
            when = datetime.fromisoformat(updated.replace("Z", "+00:00"))
        except (AttributeError, ValueError):
            continue
        if when < cutoff:
            continue
        ident = item.get("id", "")
        results.append({
            "title": ident,
            "url": "https://huggingface.co/spaces/" + ident,
            "description": "Recently updated Hugging Face Space. Open the demo to inspect what it does.",
            "meta": f"♥ {item.get('likes', 0):,} likes · updated {when.date().isoformat()}",
        })
        if len(results) == 10:
            break
    return results


SOURCES = [
    ("New AI projects (created in the last 30 days)", new_ai_repos),
    ("Established AI projects (1,000+ stars)", established_ai_repos),
    ("Recently active AI projects (updated in the last 30 days)", recently_active_ai_repos),
    ("Rising AI repositories (active in the last 7 days)", rising_ai_repos),
    ("Hacker News discussions", hacker_news),
    ("Hugging Face demos", huggingface_spaces),
]


def main():
    date = NOW.date().isoformat()
    sections = [
        f"# AI Tech Radar — {date}",
        "",
        f"> Automatically collected at {NOW.strftime('%H:%M UTC')}. These are discovery leads, not endorsements. Open the source before sharing or relying on a claim.",
        "",
        "> **Radar signals (0–100)** are a transparent heuristic based on recent updates, stars, forks, license, topics, and description availability. They are not a quality, safety, or usefulness rating; star growth is not measured.",
        "",
    ]
    total = 0
    failures = []
    seen_urls = set()
    for heading, collector in SOURCES:
        sections.extend([f"## {heading}", ""])
        try:
            items = collector()
            added = 0
            for item in items:
                if item["url"] in seen_urls:
                    continue
                seen_urls.add(item["url"])
                sections.append(f"### [{item['title']}]({item['url']})")
                if item.get("meta"):
                    sections.append(f"*{item['meta']}*")
                if item.get("description"):
                    sections.append(item["description"])
                if item.get("signals"):
                    sections.append("Signals: " + " · ".join(item["signals"]))
                sections.append("")
                total += 1
                added += 1
            if not added:
                sections.extend(["_No new matching items found in this category._", ""])
        except Exception as exc:
            failures.append(f"{heading}: {type(exc).__name__}: {exc}")
            sections.extend([f"_Source unavailable in this run: {type(exc).__name__}._", ""])

    sections.extend([
        "---", "",
        f"**Collected:** {total} unique items · **Sources unavailable:** {len(failures)}",
        "",
        "## How to turn a find into useful content",
        "1. Open the original link and verify the feature yourself.",
        "2. Try it or inspect its code; record one real use case and one limitation.",
        "3. Make a short faceless explainer: problem → demo → who benefits → honest takeaway.",
        "",
        "Sources: [GitHub Search API](https://docs.github.com/en/rest/search/search), [Hacker News Algolia API](https://hn.algolia.com/api), [Hugging Face Hub API](https://huggingface.co/docs/hub/api).",
        "",
    ])
    output = Path("reports")
    output.mkdir(exist_ok=True)
    report = "\\n".join(sections)
    (output / f"{date}.md").write_text(report, encoding="utf-8")
    (output / "latest.md").write_text(report, encoding="utf-8")
    print(f"Created reports/{date}.md with {total} unique items.")
    if failures:
        print("Some sources failed:")
        print("\\n".join(failures))


if __name__ == "__main__":
    main()
