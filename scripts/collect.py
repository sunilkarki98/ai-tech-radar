#!/usr/bin/env python3
"""Collect public AI/developer discoveries without paid APIs or API keys."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import html
import json
import math
import os
import re

UTC = timezone.utc
NOW = datetime.now(UTC)
HEADERS = {"User-Agent": "ai-tech-radar/1.0", "Accept": "application/vnd.github+json"}
if os.environ.get("GITHUB_TOKEN"):
    HEADERS["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
TIMEOUT = 20


def get_json(url):
    req = Request(url, headers=HEADERS)
    with urlopen(req, timeout=TIMEOUT) as response:
        return json.loads(response.read().decode("utf-8"))


def clean(value, limit=260):
    value = html.unescape(re.sub(r"<[^>]+>", " ", str(value or "")))
    value = re.sub(r"\s+", " ", value).strip()
    return value[:limit] + ("…" if len(value) > limit else "")


def repo_signal_score(item):
    """Return a transparent 0–90 discovery score and its component breakdown.

    This is a sorting heuristic, not a measure of software quality, safety, or fit.
    """
    pushed = item.get("pushed_at")
    try:
        days = max(0, (NOW - datetime.fromisoformat(pushed.replace("Z", "+00:00"))).days)
    except (AttributeError, ValueError):
        days = 9999

    # Recent project activity matters, but old projects are not automatically excluded.
    activity = 35 if days <= 1 else 28 if days <= 7 else 20 if days <= 30 else 10 if days <= 90 else 4 if days <= 180 else 0

    stars = max(0, int(item.get("stargazers_count") or 0))
    forks = max(0, int(item.get("forks_count") or 0))

    # Logarithmic values reward adoption without allowing huge repositories to dominate.
    adoption = min(25, round(math.log10(stars + 1) * 5))
    fork_activity = min(10, round(math.log10(forks + 1) * 2.5))

    completeness = 8 if item.get("license") else 0
    completeness += 6 if item.get("topics") else 0
    description = item.get("description") or ""
    completeness += 6 if len(description.strip()) >= 40 else 0

    penalty = 30 if item.get("archived") or item.get("disabled") else 0
    score = max(0, activity + adoption + fork_activity + completeness - penalty)

    breakdown = {
        "activity": activity,
        "adoption": adoption,
        "fork_activity": fork_activity,
        "completeness": completeness,
        "penalty": penalty,
    }
    signals = [
        f"activity: {activity}/35",
        f"star adoption: {adoption}/25",
        f"fork activity: {fork_activity}/10",
        f"repository completeness: {completeness}/20",
    ]
    if penalty:
        signals.append("archived/disabled penalty: -30")
    return score, signals, breakdown


def github_repos(query, category, sort="stars", limit=8):
    params = urlencode({"q": query, "sort": sort, "order": "desc", "per_page": limit})
    data = get_json("https://api.github.com/search/repositories?" + params)
    results = []
    for item in data.get("items", []):
        created = (item.get("created_at") or "")[:10]
        updated = (item.get("pushed_at") or "")[:10]
        score, signals, score_breakdown = repo_signal_score(item)
        results.append({
            "title": item["full_name"], "url": item["html_url"],
            "description": clean(item.get("description")) or "No description provided.",
            "category": category, "score": score, "signals": signals, "score_breakdown": score_breakdown,
            "stars": item.get("stargazers_count", 0), "forks": item.get("forks_count", 0),
            "language": item.get("language") or "Not listed",
            "created": created, "updated": updated,
            "meta": f"★ {item.get('stargazers_count', 0):,} · {item.get('language') or 'language not listed'} · updated {updated or 'unknown'}",
        })
    return results


def new_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai created:>={since} stars:>5", "New AI projects", "stars")


def established_ai_repos():
    return github_repos("topic:ai stars:>1000", "Established AI projects", "stars")


def recently_active_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>20", "Recently active projects", "updated")


def rising_ai_repos():
    since = (NOW - timedelta(days=7)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>50", "Rising repositories", "stars")


def hacker_news():
    params = urlencode({
        "tags": "story",
        "numericFilters": "created_at_i>" + str(int((NOW - timedelta(hours=24)).timestamp())),
        "query": "AI OR LLM OR agent OR open source", "hitsPerPage": 12,
    })
    data = get_json("https://hn.algolia.com/api/v1/search_by_date?" + params)
    results = []
    for item in data.get("hits", []):
        url = item.get("url") or f"https://news.ycombinator.com/item?id={item.get('objectID')}"
        results.append({
            "title": clean(item.get("title"), 180), "url": url,
            "description": clean(item.get("story_text") or item.get("title")),
            "category": "Hacker News discussions", "score": None,
            "meta": f"▲ {item.get('points') or 0} points · {item.get('num_comments') or 0} comments",
            "points": item.get("points") or 0,
        })
    return results


def huggingface_spaces():
    data = get_json("https://huggingface.co/api/spaces?" + urlencode({"sort": "likes", "direction": "-1", "limit": 40}))
    cutoff = NOW - timedelta(days=7)
    results = []
    for item in data:
        try:
            when = datetime.fromisoformat(item["lastModified"].replace("Z", "+00:00"))
        except (KeyError, AttributeError, ValueError):
            continue
        if when < cutoff:
            continue
        ident = item.get("id", "")
        results.append({
            "title": ident, "url": "https://huggingface.co/spaces/" + ident,
            "description": "Recently updated Hugging Face Space. Open the demo to inspect what it does.",
            "category": "Hugging Face demos", "score": None,
            "meta": f"♥ {item.get('likes', 0):,} likes · updated {when.date().isoformat()}",
            "likes": item.get("likes", 0), "updated": when.date().isoformat(),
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
        f"# AI Tech Radar — {date}", "",
        f"> Automatically collected at {NOW.strftime('%H:%M UTC')}. These are discovery leads, not endorsements. Open the source before sharing or relying on a claim.",
        "",
        "> **Radar signal score (0–90)** combines recent activity (35), star adoption (25), fork activity (10), and repository completeness (20), with a 30-point penalty for archived or disabled repositories. The score is a sorting heuristic—not a quality, safety, or usefulness rating.",
        "",
    ]
    total = 0
    failures = []
    seen_urls = set()
    json_sections = []
    all_items = []

    for heading, collector in SOURCES:
        sections.extend([f"## {heading}", ""])
        category_items = []
        try:
            items = collector()
            for item in items:
                if item["url"] in seen_urls:
                    continue
                seen_urls.add(item["url"])
                category_items.append(item)
            category_items.sort(key=lambda x: (x.get("score") if x.get("score") is not None else -1, x.get("stars", x.get("points", x.get("likes", 0)))), reverse=True)
            if not category_items:
                sections.extend(["_No new matching items found in this category._", ""])
            for item in category_items:
                sections.append(f"### [{item['title']}]({item['url']})")
                if item.get("score") is not None:
                    sections.append(f"*Signal score {item['score']}/90 · {item['meta']}*")
                    sections.append(item["description"])
                    sections.append("Signals: " + " · ".join(item.get("signals", [])))
                else:
                    sections.append(f"*{item.get('meta', '')}*")
                    sections.append(item.get("description", ""))
                sections.append("")
                total += 1
                all_items.append(item)
        except Exception as exc:
            failures.append(f"{heading}: {type(exc).__name__}: {exc}")
            sections.extend([f"_Source unavailable in this run: {type(exc).__name__}._", ""])
        json_sections.append({"name": heading, "items": category_items})

    ranked_repos = sorted(
        (item for item in all_items if item.get("score") is not None),
        key=lambda item: (item.get("score", -1), item.get("stars", 0), item.get("updated", "")),
        reverse=True,
    )
    if ranked_repos:
        sections.extend(["## Highest-scoring repository signals", ""])
        for rank, item in enumerate(ranked_repos[:10], start=1):
            sections.append(
                f"{rank}. [{item['title']}]({item['url']}) — "
                f"**{item['score']}/90** · {item.get('stars', 0):,} stars"
            )
        sections.append("")

    sections.extend([
        "---", "", f"**Collected:** {total} unique items · **Sources unavailable:** {len(failures)}", "",
        "## How to turn a find into useful content",
        "1. Open the original link and verify the feature yourself.",
        "2. Try it or inspect its code; record one real use case and one limitation.",
        "3. Make a short faceless explainer: problem → demo → who benefits → honest takeaway.", "",
        "Sources: [GitHub Search API](https://docs.github.com/en/rest/search/search), [Hacker News Algolia API](https://hn.algolia.com/api), [Hugging Face Hub API](https://huggingface.co/docs/hub/api).", "",
    ])
    output = Path("reports")
    output.mkdir(exist_ok=True)
    report = "\n".join(sections)
    payload = {
        "date": date, "collected_at": NOW.isoformat(), "total": total,
        "sources_unavailable": failures, "score_max": 90, "top_discoveries": ranked_repos[:10], "score_note": "Signal score 0–90 combines activity (35), star adoption (25), fork activity (10), and repository completeness (20), less an archived/disabled penalty (30). It is a discovery sorting heuristic, not a quality, safety, or usefulness rating.",
        "sections": json_sections, "items": all_items,
    }
    (output / f"{date}.md").write_text(report, encoding="utf-8")
    (output / "latest.md").write_text(report, encoding="utf-8")
    (output / "latest.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Created reports/{date}.md and reports/latest.json with {total} unique items.")
    if failures:
        print("Some sources failed:")
        print("\n".join(failures))


if __name__ == "__main__":
    main()
