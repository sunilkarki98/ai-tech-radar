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


def github_repos():
    since = (NOW - timedelta(days=7)).date().isoformat()
    params = urlencode({
        "q": f"topic:ai pushed:>={since} stars:>10",
        "sort": "stars", "order": "desc", "per_page": 12,
    })
    data = get_json("https://api.github.com/search/repositories?" + params)
    return [{
        "title": item["full_name"],
        "url": item["html_url"],
        "description": clean(item.get("description")),
        "meta": f"★ {item.get('stargazers_count', 0):,} · {item.get('language') or 'language not listed'}",
    } for item in data.get("items", [])]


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
    ("GitHub AI repositories", github_repos),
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
    ]
    total = 0
    failures = []
    for heading, collector in SOURCES:
        sections.extend([f"## {heading}", ""])
        try:
            items = collector()
            if not items:
                sections.extend(["_No matching items found in this run._", ""])
            for item in items:
                sections.append(f"### [{item['title']}]({item['url']})")
                if item.get("meta"):
                    sections.append(f"*{item['meta']}*")
                if item.get("description"):
                    sections.append(item["description"])
                sections.append("")
                total += 1
        except Exception as exc:
            failures.append(f"{heading}: {type(exc).__name__}: {exc}")
            sections.extend([f"_Source unavailable in this run: {type(exc).__name__}._", ""])

    sections.extend([
        "---", "",
        f"**Collected:** {total} items · **Sources unavailable:** {len(failures)}",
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
    print(f"Created reports/{date}.md with {total} items.")
    if failures:
        print("Some sources failed:")
        print("\\n".join(failures))


if __name__ == "__main__":
    main()
