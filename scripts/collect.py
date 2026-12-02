#!/usr/bin/env python3
"""Collect public AI/developer discoveries without paid APIs or API keys."""
from datetime import datetime, timedelta, timezone
import base64
from difflib import SequenceMatcher
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import html
import json
import math
import os
import re
import time

UTC = timezone.utc
NOW = datetime.now(UTC)
HEADERS = {"User-Agent": "ai-tech-radar/1.0", "Accept": "application/vnd.github+json"}
if os.environ.get("GITHUB_TOKEN"):
    HEADERS["Authorization"] = "Bearer " + os.environ["GITHUB_TOKEN"]
TIMEOUT = 20


MAX_ATTEMPTS = 3
RETRYABLE_HTTP_STATUS = {429, 500, 502, 503, 504}


def retry_delay(attempt, headers=None):
    """Calculate a bounded retry delay, honoring Retry-After and rate-limit reset."""
    headers = headers or {}
    retry_after = headers.get("Retry-After")
    if retry_after:
        try:
            return min(15.0, max(0.0, float(retry_after)))
        except (TypeError, ValueError):
            try:
                retry_at = parsedate_to_datetime(retry_after)
                if retry_at.tzinfo is None:
                    retry_at = retry_at.replace(tzinfo=UTC)
                return min(15.0, max(0.0, (retry_at - datetime.now(UTC)).total_seconds()))
            except (TypeError, ValueError, OverflowError):
                pass

    reset_at = headers.get("X-RateLimit-Reset")
    if reset_at:
        try:
            return min(15.0, max(0.0, float(reset_at) - datetime.now(UTC).timestamp()))
        except (TypeError, ValueError):
            pass
    return min(2 ** attempt, 8)


def get_json(url):
    """Fetch JSON with bounded retries for temporary network/API failures."""
    for attempt in range(MAX_ATTEMPTS):
        try:
            req = Request(url, headers=HEADERS)
            with urlopen(req, timeout=TIMEOUT) as response:
                return json.loads(response.read().decode("utf-8"))
        except HTTPError as exc:
            rate_limited = (
                exc.code == 403
                and exc.headers
                and exc.headers.get("X-RateLimit-Remaining") == "0"
            )
            if (exc.code not in RETRYABLE_HTTP_STATUS and not rate_limited) or attempt == MAX_ATTEMPTS - 1:
                raise
            time.sleep(retry_delay(attempt, exc.headers))
        except (URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError):
            if attempt == MAX_ATTEMPTS - 1:
                raise
            time.sleep(retry_delay(attempt))
    raise RuntimeError("Request failed without returning a response.")


def parse_datetime(value):
    """Parse an API timestamp safely and normalize it to UTC."""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed.replace(tzinfo=UTC) if parsed.tzinfo is None else parsed


def safe_int(value, default=0):
    """Convert untrusted API values to a non-negative integer."""
    try:
        return max(0, int(value))
    except (TypeError, ValueError, OverflowError):
        return default


def build_audience_evidence(item):
    """Build source-backed evidence prompts for each audience; never infer outcomes."""
    developers = []
    if item.get("language"):
        developers.append(f"Primary language: {item['language']}")
    if item.get("license"):
        developers.append(f"License: {item['license']}")
    else:
        developers.append("License: not listed in the collected data; verify before use")
    last_updated = item.get("updated") or item.get("published_at")
    if last_updated:
        developers.append(f"Latest activity date: {last_updated}")
    if item.get("archived") or item.get("disabled"):
        developers.append("Repository or demo is marked archived/disabled; inspect before relying on it")
    if item.get("security_ecosystem"):
        developers.append("Authorized scope only: test systems you own or have explicit permission to assess.")
    if item.get("open_issues_count") is not None:
        developers.append(f"Open issues and pull requests: {safe_int(item.get('open_issues_count'))}")
    if item.get("latest_release_tag"):
        published_at = item.get("latest_release_published_at")
        release_date = published_at[:10] if isinstance(published_at, str) else "publication date not listed"
        age_days = item.get("latest_release_age_days")
        age_note = f", {age_days} days ago" if isinstance(age_days, int) else ""
        developers.append(
            f"Latest published release: {item['latest_release_tag']} ({release_date}{age_note})"
        )
    elif item.get("release_lookup_status") == "no_published_release":
        developers.append("No published latest release is listed by GitHub; tags may still exist")

    founders = []
    if item.get("stars") is not None or item.get("forks") is not None:
        founders.append(
            f"Community signals: {safe_int(item.get('stars')):,} stars and "
            f"{safe_int(item.get('forks')):,} forks"
        )
    elif item.get("likes") is not None or item.get("points") is not None:
        founders.append(
            f"Engagement signals: {safe_int(item.get('likes', item.get('points'))):,}"
        )
    if item.get("topics"):
        founders.append("Explore adjacent areas: " + ", ".join(item["topics"][:6]))
    if item.get("homepage"):
        founders.append("Project homepage is available; investigate product positioning and alternatives")
    if item.get("latest_release_tag"):
        published_at = item.get("latest_release_published_at")
        release_date = published_at[:10] if isinstance(published_at, str) else "publication date not listed"
        age_days = item.get("latest_release_age_days")
        if isinstance(age_days, int):
            founders.append(
                f"Latest recorded release: {item['latest_release_tag']} published {release_date} "
                f"({age_days} days ago); inspect what changed"
            )
        else:
            founders.append(
                f"Latest recorded release: {item['latest_release_tag']} published {release_date}; inspect what changed"
            )
    founders.append("Popularity and engagement do not establish customer demand or willingness to pay")

    creators = []
    if item.get("readme_summary") or item.get("description"):
        creators.append(
            "Research starting point: "
            + clean(item.get("readme_summary") or item["description"], 180)
        )
    creators.append("Primary source: " + str(item.get("url", "")))
    if item.get("discussion_url"):
        creators.append("Community discussion: " + str(item["discussion_url"]))
    if item.get("homepage"):
        creators.append("Project/demo homepage: " + str(item["homepage"]))
    if item.get("latest_release_tag") and item.get("latest_release_url"):
        published_at = item.get("latest_release_published_at")
        release_date = published_at[:10] if isinstance(published_at, str) else "publication date not listed"
        creators.append(
            f"Latest release to inspect: {item['latest_release_tag']} ({release_date}) — {item['latest_release_url']}"
        )
    if last_updated:
        creators.append(f"Date to verify in coverage: {last_updated}")
    creators.append("Test the workflow and verify claims before publishing")

    return {
        "developers": developers,
        "founders": founders,
        "creators": creators,
    }


def github_latest_release(full_name):
    """Return the latest published GitHub release metadata when one exists."""
    if not isinstance(full_name, str) or not re.fullmatch(r"[^/]+/[^/]+", full_name):
        return {"release_lookup_status": "unavailable"}

    url = f"https://api.github.com/repos/{full_name}/releases/latest"
    try:
        data = get_json(url)
    except HTTPError as exc:
        if exc.code == 404:
            return {"release_lookup_status": "no_published_release"}
        return {"release_lookup_status": "unavailable"}
    except Exception:
        # Release metadata is useful but optional; a failure must not discard a discovery.
        return {"release_lookup_status": "unavailable"}

    if not isinstance(data, dict) or not data.get("tag_name"):
        return {"release_lookup_status": "unavailable"}

    published_at = data.get("published_at")
    published_datetime = parse_datetime(published_at)
    release_age_days = (
        max(0, (NOW - published_datetime).days) if published_datetime else None
    )
    return {
        "release_lookup_status": "found",
        "latest_release_tag": clean(data.get("tag_name"), 80),
        "latest_release_published_at": published_at,
        "latest_release_age_days": release_age_days,
        "latest_release_url": data.get("html_url"),
        "latest_release_prerelease": bool(data.get("prerelease")),
    }
def clean(value, limit=260):
    value = html.unescape(re.sub(r"<[^>]+>", " ", str(value or "")))
    value = re.sub(r"\s+", " ", value).strip()
    return value[:limit] + ("…" if len(value) > limit else "")



def _is_navigation_or_language_line(line):
    """Reject badge, navigation and language-switcher rows from README summaries."""
    if not line:
        return True

    if re.match(r"^\[!?\[[^]]*\]\([^)]*\)\]\([^)]*\)$", line):
        return True

    link_count = len(re.findall(r"\[[^]]+\]\([^)]*\)", line))
    has_sentence = bool(re.search(r"[.!?。！？]", line))
    if link_count >= 2 and not has_sentence:
        return True

    # Many short labels separated by middots/pipes are usually locale menus or nav.
    parts = [part.strip() for part in re.split(r"\s*[·|]\s*", line) if part.strip()]
    if (
        len(parts) >= 7
        and not has_sentence
        and all(len(part) <= 30 for part in parts)
    ):
        return True

    language_labels = {
        "english", "简体中文", "繁體中文", "繁体中文", "日本語", "한국어",
        "türkçe", "русский", "tiếng việt", "deutsch", "español",
        "français", "українська", "polski", "português", "فارسی",
        "العربية", "bahasa indonesia", "italiano", "ελληνικά", "മലയാളം",
        "română", "romana", "български",
    }
    if len(parts) >= 5 and sum(part.casefold() in language_labels for part in parts) >= 3:
        return True

    return False


def _is_readme_call_to_action(sentence):
    """Identify promotional and navigation sentences that are not project overviews."""
    sentence = sentence.strip()
    if re.match(
        r"^(join|follow|visit|read|check out|star us|star the project|contribute|download|subscribe|watch|support us|sponsor|see a feature|understand how it works|ask your agent|click here|read more)\b",
        sentence,
        re.IGNORECASE,
    ):
        return True

    if re.match(
        r"^(website|docs|documentation|faq|quickstart|quick start|releases|showcases|paper|citation|getting started)\b",
        sentence,
        re.IGNORECASE,
    ):
        return True

    parts = [part.strip() for part in re.split(r"\s*[·|]\s*", sentence) if part.strip()]
    nav_terms = {
        "website", "docs", "documentation", "faq", "quickstart",
        "quick start", "releases", "showcases", "paper", "citation",
        "getting started", "q&a", "discord",
    }
    if len(parts) >= 3 and sum(part.casefold() in nav_terms for part in parts) >= 2:
        return True

    return False


def _compact_project_summary(text, limit=280):
    """Keep up to two complete source sentences, with a safe word-boundary fallback."""
    text = re.sub(r"\s+", " ", text).strip()
    if not text:
        return None

    sentences = re.split(r"(?<=[.!?。！？])\s+", text)
    chosen = []
    for sentence in sentences:
        sentence = sentence.strip()
        if len(sentence) < 20 or _is_readme_call_to_action(sentence):
            continue
        candidate = " ".join(chosen + [sentence])
        if len(candidate) <= limit:
            chosen.append(sentence)
        elif not chosen:
            shortened = sentence[:limit].rsplit(" ", 1)[0].rstrip(" ,;:-")
            return shortened + "…" if shortened else None
        else:
            break
        if len(chosen) == 2:
            break

    return " ".join(chosen) if chosen else None


def extract_readme_summary(markdown, limit=280):
    """Extract a short, useful overview from prose written by the project maintainers."""
    if not isinstance(markdown, str) or not markdown.strip():
        return None

    text = re.sub(r"(?s)<!--.*?-->", " ", markdown)
    text = re.sub(r"(?ms)^\s*```.*?^```\s*", " ", text)
    text = re.sub(r"(?m)^\s*\[[^\]]+\]:.*$", " ", text)
    text = re.sub(r"(?is)<(script|style|svg|picture)\b.*?</\1\s*>", " ", text)

    paragraphs = re.split(r"\n\s*\n", text)
    for paragraph in paragraphs:
        useful_lines = []
        for raw_line in paragraph.splitlines():
            line = raw_line.strip()
            if not line or line.startswith(("|", ">", "---", "```")):
                continue
            if line.startswith("#"):
                continue
            if re.match(r"^\s*[-*+]\s*(?:\[[ xX]\]\s*)?", line):
                continue
            if re.match(r"^!\[[^]]*\]\(", line):
                continue
            if re.search(r"<(?:img|div|picture|svg|table)\b", line, re.IGNORECASE):
                continue
            if _is_navigation_or_language_line(line):
                continue
            useful_lines.append(line)

        candidate = " ".join(useful_lines).strip()
        if not candidate:
            continue

        candidate = re.sub(r"\[!\[[^]]*\]\([^)]*\)\]\([^)]*\)", " ", candidate)
        candidate = re.sub(r"!\[[^]]*\]\([^)]*\)", " ", candidate)
        candidate = re.sub(r"\[([^]]+)\]\([^)]*\)", r"\1", candidate)
        candidate = re.sub(r"\[([^]]+)\]\[[^]]*\]", r"\1", candidate)
        candidate = re.sub(r"<https?://[^>]+>", " ", candidate)
        candidate = re.sub(r"https?://\S+", " ", candidate)
        candidate = re.sub(r"[#*_~`]+", "", candidate)
        candidate = re.sub(r"<[^>]+>", " ", candidate)
        candidate = re.sub(r"\s+", " ", candidate).strip()

        if re.match(
            r"^(new since|what'?s new|changelog|release notes|table of contents|contents|quick links|navigation|features|installation|getting started|see a feature you like|understand how it works|click here|read more)\b",
            candidate,
            re.IGNORECASE,
        ):
            continue
        if _is_navigation_or_language_line(candidate):
            continue
        if len(candidate) < 55:
            continue
        if candidate.lower() in {"welcome to the project", "coming soon", "work in progress"}:
            continue

        summary = _compact_project_summary(candidate, limit=limit)
        if summary:
            return summary

    return None

def github_readme_summary(full_name):
    """Fetch a repository README and extract its opening, maintainer-written overview."""
    if not isinstance(full_name, str) or not re.fullmatch(r"[^/]+/[^/]+", full_name):
        return None

    try:
        data = get_json(f"https://api.github.com/repos/{full_name}/readme")
        content = data.get("content") if isinstance(data, dict) else None
        encoding = data.get("encoding") if isinstance(data, dict) else None
        if not isinstance(content, str) or encoding != "base64":
            return None
        markdown = base64.b64decode(content).decode("utf-8", errors="replace")
        return extract_readme_summary(markdown)
    except Exception:
        # README enrichment is optional; never drop a discovery when it fails.
        return None


def repo_signal_score(item, now=None):
    """Return a transparent 0–65 discovery score and its component breakdown.

    This is a sorting heuristic, not a measure of software quality, safety, or fit.
    """
    current_time = now or NOW
    pushed = parse_datetime(item.get("pushed_at"))
    days = max(0, (current_time - pushed).days) if pushed else 9999

    # Activity rewards recent work without allowing a single recent commit to decide the ranking.
    activity = 25 if days <= 1 else 20 if days <= 7 else 14 if days <= 30 else 8 if days <= 90 else 3 if days <= 180 else 0

    stars = safe_int(item.get("stargazers_count"))
    forks = safe_int(item.get("forks_count"))

    # Logarithmic adoption and fork signals reduce popularity's dominance.
    adoption = min(20, round(math.log10(stars + 1) * 3.2))
    fork_activity = min(10, round(math.log10(forks + 1) * 1.5))

    completeness = 4 if item.get("license") else 0
    completeness += 3 if item.get("topics") else 0
    description = item.get("description") or ""
    completeness += 3 if len(description.strip()) >= 40 else 0

    penalty = 25 if item.get("archived") or item.get("disabled") else 0
    score = max(0, activity + adoption + fork_activity + completeness - penalty)

    breakdown = {
        "activity": activity,
        "adoption": adoption,
        "fork_activity": fork_activity,
        "completeness": completeness,
        "penalty": penalty,
    }
    signals = [
        f"activity: {activity}/25",
        f"star adoption: {adoption}/20",
        f"fork activity: {fork_activity}/10",
        f"repository completeness: {completeness}/10",
    ]
    if penalty:
        signals.append("archived/disabled penalty: -25")
    return score, signals, breakdown

AI_RELEVANCE_CAPABILITIES = (
    "agent", "llm", "large language model", "inference", "fine-tun",
    "model training", "machine learning", "deep learning", "neural network",
    "transformer", "embedding", "vector search", "retrieval augmented",
    "rag", "prompt", "tokenizer", "computer vision", "image generation",
    "text generation", "speech recognition", "text to speech", "multimodal",
    "model evaluation", "benchmark", "dataset", "gpu", "cuda", "mcp",
    "generative ai", "ai assistant", "ai-powered", "ai powered",
)


def ai_repo_relevance_decision(item):
    """Return eligibility, matching capability evidence, and a rejection reason."""
    title = str(item.get("full_name") or item.get("title") or "")
    description = str(item.get("description") or "")
    topics = item.get("topics") if isinstance(item.get("topics"), list) else []
    text = " ".join([title, description, " ".join(str(topic) for topic in topics)]).casefold()
    matched = [term for term in AI_RELEVANCE_CAPABILITIES if term in text]
    if not matched:
        return False, [], "No concrete AI capability found in repository name, description, or topics."

    exclusion_patterns = (
        (r"\b(internships?|job boards?|job listings?|job openings?|career opportunities|vacancies)\b",
         "Employment or internship listing; not a software discovery."),
        (r"\b(new grad|entry[- ]level|graduate)\b.{0,70}\b(jobs?|roles?|hiring)\b",
         "Recruitment or job-collection content; not a software discovery."),
        (r"\b(jobs?|hiring|recruitment)\b.{0,70}\b(list|board|openings?|vacancies|roles)\b",
         "Recruitment or job-collection content; not a software discovery."),
        (r"\b(resume templates?|cv templates?|wallpapers?|desktop themes?)\b",
         "Template, wallpaper, or theme content; not an AI software project."),
        (r"\b(awesome list|curated list|list of (ai|machine learning|llm|agent) tools|directory of (ai|machine learning|llm) tools)\b",
         "Curated list or directory rather than a software project."),
    )
    for pattern, reason in exclusion_patterns:
        if re.search(pattern, text):
            return False, [], reason
    return True, matched[:5], None


def ai_repo_relevance(item):
    """Compatibility wrapper: return eligibility and matching capability evidence."""
    relevant, evidence, _reason = ai_repo_relevance_decision(item)
    return relevant, evidence


def _normalize_duplicate_text(value):
    """Normalize repository text for conservative duplicate-candidate review."""
    value = str(value or "").casefold()
    value = re.sub(r"https?://\S+", " ", value)
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def find_duplicate_groups(items):
    """Annotate likely copied repository listings without removing any project.

    Only long, substantive descriptions and strongly matching repository slugs
    are considered. Forks and mirrors remain visible for human review.
    """
    candidates = []
    for item in items:
        title = str(item.get("title") or item.get("full_name") or "")
        slug = title.rsplit("/", 1)[-1]
        description = _normalize_duplicate_text(item.get("description"))
        if len(description) < 65 or len(description.split()) < 8:
            continue
        candidates.append((item, _normalize_duplicate_text(slug), description))

    groups = []
    assigned = set()
    for index, (item, slug, description) in enumerate(candidates):
        if index in assigned:
            continue
        cluster = [(item, slug, description)]
        for other_index in range(index + 1, len(candidates)):
            if other_index in assigned:
                continue
            other, other_slug, other_description = candidates[other_index]
            slug_similarity = SequenceMatcher(None, slug, other_slug).ratio()
            description_similarity = SequenceMatcher(None, description, other_description).ratio()
            same_description = description == other_description
            same_project_name = slug_similarity >= 0.88
            if same_project_name and (same_description or description_similarity >= 0.96):
                cluster.append((other, other_slug, other_description))
                assigned.add(other_index)

        if len(cluster) < 2:
            continue
        assigned.add(index)
        names = sorted(str(entry[0].get("title") or "") for entry in cluster)
        group_id = f"possible-duplicate-{len(groups) + 1}"
        reason = "Repository names and maintainer descriptions are unusually similar. This is a review signal, not proof of copying."
        for entry, _entry_slug, _entry_description in cluster:
            entry["duplicate_review"] = {
                "group": group_id,
                "reason": reason,
                "related_repositories": [name for name in names if name != str(entry.get("title") or "")],
            }
        groups.append({"id": group_id, "repositories": names, "reason": reason})
    return groups

def github_repos(query, category, sort="stars", limit=8, require_ai_relevance=False):
    # Fetch extra candidates when relevance filtering is enabled so false positives
    # do not leave the discovery section unnecessarily empty.
    fetch_limit = min(100, limit * 3) if require_ai_relevance else limit
    params = urlencode({"q": query, "sort": sort, "order": "desc", "per_page": fetch_limit})
    data = get_json("https://api.github.com/search/repositories?" + params)
    if not isinstance(data, dict) or not isinstance(data.get("items"), list):
        raise ValueError("GitHub Search API returned an unexpected response.")

    results = []
    rejection_reasons = {}
    rejected_candidates = 0
    for item in data["items"]:
        if not isinstance(item, dict) or not item.get("full_name") or not item.get("html_url"):
            continue
        relevance_evidence = []
        if require_ai_relevance:
            is_relevant, relevance_evidence, rejection_reason = ai_repo_relevance_decision(item)
            if not is_relevant:
                rejected_candidates += 1
                rejection_reasons[rejection_reason] = rejection_reasons.get(rejection_reason, 0) + 1
                continue
        created_at = item.get("created_at")
        pushed_at = item.get("pushed_at")
        created = (created_at or "")[:10]
        updated = (pushed_at or "")[:10]
        stars = safe_int(item.get("stargazers_count"))
        forks = safe_int(item.get("forks_count"))
        score, signals, score_breakdown = repo_signal_score(item)
        language = item.get("language") or "Not listed"
        license_data = item.get("license") if isinstance(item.get("license"), dict) else {}
        license_name = license_data.get("spdx_id") or license_data.get("name")
        if isinstance(license_name, str) and license_name.upper() in {"NOASSERTION", "NONE"}:
            license_name = None
        raw_topics = item.get("topics")
        topics = [clean(topic, 80) for topic in raw_topics if isinstance(topic, str)] if isinstance(raw_topics, list) else []
        archived = bool(item.get("archived"))
        disabled = bool(item.get("disabled"))
        open_issues = safe_int(item.get("open_issues_count"))
        homepage = item.get("homepage") or None
        results.append({
            "title": item["full_name"],
            **({"ai_relevance_evidence": relevance_evidence} if require_ai_relevance else {}), "url": item["html_url"],
            "description": clean(item.get("description")) or "No description provided.",
            "category": category, "score": score, "signals": signals, "score_breakdown": score_breakdown,
            "stars": stars, "forks": forks,
            "is_fork": bool(item.get("fork")),
            "watchers": safe_int(item.get("watchers_count")),
            "language": language,
            "license": license_name, "topics": topics,
            "archived": archived, "disabled": disabled,
            "open_issues_count": open_issues, "homepage": homepage,
            "created": created, "updated": updated,
            "created_at": created_at, "pushed_at": pushed_at,
            "default_branch": item.get("default_branch"),
            "meta": f"★ {stars:,} · {language} · updated {updated or 'unknown'}",
        })
    if require_ai_relevance:
        filter_summary = {
            "candidates_checked": len(data["items"]),
            "rejected_candidates": rejected_candidates,
            "rejection_reasons": rejection_reasons,
        }
        for result in results:
            result["ai_relevance_filter_summary"] = filter_summary
        return results[:limit]
    return results


def new_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai created:>={since} stars:>5", "New AI projects", "stars", require_ai_relevance=True)


def established_ai_repos():
    return github_repos("topic:ai stars:>1000", "Established AI projects", "stars", require_ai_relevance=True)


def emerging_ai_repos():
    """Find active AI repositories with smaller audiences, not just star leaders."""
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(
        f"topic:ai pushed:>={since} stars:1..500",
        "Emerging AI projects (1–500 stars)",
        "updated",
        require_ai_relevance=True,
    )


def recently_active_ai_repos():
    since = (NOW - timedelta(days=30)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>20", "Recently active projects", "updated", require_ai_relevance=True)


def recently_active_watchlist():
    since = (NOW - timedelta(days=7)).date().isoformat()
    return github_repos(f"topic:ai pushed:>={since} stars:>50", "Recently active watchlist", "stars", require_ai_relevance=True)


def hacker_news():
    params = urlencode({
        "tags": "story",
        "numericFilters": "created_at_i>" + str(int((NOW - timedelta(days=7)).timestamp())),
        "query": "AI OR LLM OR agent OR MCP OR open source", "hitsPerPage": 20,
    })
    data = get_json("https://hn.algolia.com/api/v1/search_by_date?" + params)
    if not isinstance(data, dict) or not isinstance(data.get("hits"), list):
        raise ValueError("Hacker News API returned an unexpected response.")
    results = []
    for item in data["hits"]:
        if not isinstance(item, dict) or not item.get("title"):
            continue
        url = item.get("url") or (
            f"https://news.ycombinator.com/item?id={item.get('objectID')}"
            if item.get("objectID") else None
        )
        if not url:
            continue
        points = safe_int(item.get("points"))
        comments = safe_int(item.get("num_comments"))
        results.append({
            "title": clean(item.get("title"), 180), "url": url,
            "discussion_url": (
                f"https://news.ycombinator.com/item?id={item.get('objectID')}"
                if item.get("objectID") else None
            ),
            "external_url": item.get("url"),
            "description": clean(item.get("story_text") or item.get("title")),
            "category": "Hacker News discussions", "score": None,
            "meta": f"▲ {points} points · {comments} comments",
            "points": points, "comments": comments,
            "author": item.get("author"), "published_at": item.get("created_at"),
        })
    return results


def _huggingface_space_has_ai_task(tags):
    """Require a concrete model task; ecosystem labels such as agents/MCP are insufficient."""
    concrete_tasks = {
        "text-generation",
        "image-generation",
        "text-to-image",
        "text-to-video",
        "image-to-video",
        "automatic-speech-recognition",
        "text-to-speech",
        "visual-question-answering",
    }
    normalized = {
        str(tag).strip().casefold().replace("_", "-")
        for tag in tags if isinstance(tag, str)
    }
    return bool(normalized.intersection(concrete_tasks))


def huggingface_spaces():
    """Collect recently updated Spaces that advertise a concrete AI model task."""
    # Broad ecosystem labels do not establish that a Space is an AI demo.
    filter_tags = [
        "text-generation",
        "image-generation",
        "automatic-speech-recognition",
        "text-to-speech",
        "text-to-video",
        "image-to-video",
        "visual-question-answering",
    ]
    cutoff = NOW - timedelta(days=7)
    by_id = {}

    for filter_tag in filter_tags:
        params = urlencode({
            "filter": filter_tag,
            "sort": "lastModified",
            "direction": "-1",
            "limit": 30,
            "full": "true",
        })
        data = get_json("https://huggingface.co/api/spaces?" + params)
        if not isinstance(data, list):
            raise ValueError("Hugging Face Spaces API returned an unexpected response.")

        for item in data:
            if not isinstance(item, dict) or not item.get("id"):
                continue
            when = parse_datetime(item.get("lastModified"))
            if not when or when < cutoff or item.get("disabled"):
                continue

            ident = item["id"]
            card_data = item.get("cardData") if isinstance(item.get("cardData"), dict) else {}
            runtime = item.get("runtime") if isinstance(item.get("runtime"), dict) else {}
            tags = item.get("tags") if isinstance(item.get("tags"), list) else []
            card_tags = card_data.get("tags") if isinstance(card_data.get("tags"), list) else []
            normalized_tags = list(dict.fromkeys(
                clean(tag, 80) for tag in (tags + card_tags) if isinstance(tag, str)
            ))
            if not _huggingface_space_has_ai_task(normalized_tags):
                continue

            likes = safe_int(item.get("likes"))
            description = (
                card_data.get("short_description")
                or card_data.get("title")
                or item.get("description")
                or f"Recently updated Space tagged for {filter_tag}."
            )

            candidate = {
                "title": ident,
                "url": "https://huggingface.co/spaces/" + ident,
                "description": clean(description),
                "category": "Hugging Face AI demos",
                "score": None,
                "meta": f"♥ {likes:,} likes · updated {when.date().isoformat()}",
                "likes": likes,
                "updated": when.date().isoformat(),
                "last_modified": when.isoformat(),
                "sdk": item.get("sdk"),
                "license": card_data.get("license"),
                "tags": normalized_tags,
                "filter_tags": [filter_tag],
                "runtime_stage": runtime.get("stage"),
                "disabled": False,
            }

            existing = by_id.get(ident)
            if existing:
                existing["filter_tags"] = sorted(set(existing["filter_tags"] + [filter_tag]))
                existing["tags"] = list(dict.fromkeys(existing["tags"] + normalized_tags))
                if when > parse_datetime(existing["last_modified"]):
                    candidate["filter_tags"] = existing["filter_tags"]
                    candidate["tags"] = existing["tags"]
                    by_id[ident] = candidate
            else:
                by_id[ident] = candidate

    results = sorted(
        by_id.values(),
        key=lambda item: (item.get("last_modified") or "", item.get("likes", 0)),
        reverse=True,
    )
    return results[:12]

def _agent_category_relevant(item, category):
    """Validate category fit from the repository's own name and description."""
    title = str(item.get("title") or "").casefold().replace("-", " ").replace("_", " ")
    description = str(item.get("description") or "").casefold()
    primary = f"{title} {description}"
    topics = " ".join(str(topic).casefold().replace("-", " ") for topic in item.get("topics") or [])

    rules = {
        "Agent skills": (
            ("skill", "skill.md", "skills for", "skill library"),
            ("agent", "llm", "claude", "codex", "copilot", "cursor"),
        ),
        "Agent frameworks": (
            ("framework", "orchestrat", "agent runtime", "agent sdk",
             "multi agent", "multi-agent", "harness", "agent engineering platform"),
            ("agent", "llm", "language model"),
        ),
        "Agent tools & integrations": (
            ("tool calling", "tool-calling", "function calling", "function-calling",
             "toolkit", "tools for agents", "agent tool", "browser use",
             "browser automation", "computer use", "agent integration", "agent action"),
            ("agent", "llm", "language model", "claude", "codex"),
        ),
        "MCP servers & integrations": (
            ("mcp", "model context protocol"),
            ("agent", "llm", "claude", "codex", "cursor"),
        ),
        "Agent memory & retrieval": (
            ("agent memory", "memory for agents", "llm memory", "long term memory",
             "long-term memory", "conversation memory", "memory layer",
             "retrieval augmented", "context management"),
            ("agent", "llm", "language model"),
        ),
        "Agent evaluation & observability": (
            ("evaluation", "evals", "benchmark", "observability", "tracing",
             "monitoring", "reliability testing", "agent testing"),
            ("agent", "llm", "language model", "genai", " ai "),
        ),
    }
    required, context = rules[category]
    has_purpose = any(term in primary for term in required)
    has_context = any(term in primary for term in context)
    if category == "Agent skills":
        # Use agent-related repository topics as supporting context, but keep
        # an explicit skill marker in the title/description to avoid false positives.
        has_context = has_context or any(term in topics for term in context)

    if category == "MCP servers & integrations":
        has_mcp_identity = "mcp" in title or "model context protocol" in description
        describes_server = any(term in description for term in ("server", "protocol"))
        return has_mcp_identity and (describes_server or "mcp" in title)
    if category == "Agent memory & retrieval":
        security_terms = (
            "security testing", "security scanner", "penetration test", "pentest",
            "authorization", "access control", "tenant isolation", "cross tenant",
            "idor", "bola", "vulnerability", "guardrail", "firewall",
        )
        return has_purpose and has_context and not any(term in primary for term in security_terms)
    return has_purpose and has_context

def _security_category_relevant(item, category):
    """Keep security discoveries tied to a concrete security engineering purpose."""
    title = str(item.get("title") or "").casefold().replace("-", " ").replace("_", " ")
    description = str(item.get("description") or "").casefold()
    primary = f"{title} {description}"

    # Curated directories and tutorials can be useful resources, but this lane
    # is for tools people can evaluate and use, not lists or learning articles.
    resource_only_markers = (
        "awesome list", "list of tools", "list of api", "list of apis",
        "curated list", "a list of", "tutorial", "tutorials", "lessons to",
        "course", "homelab teaching", "learn cloud security by building",
        "learning resources", "cheat sheet", "cheatsheet", "testing guide",
        "security guide", "study plan", "knowledge base", "collection of tools",
        "complete roadmap", "roadmap for", "penetration testing roadmap",
        "a comprehensive guide", "for beginners",
    )
    repository_slug = title.rsplit("/", 1)[-1].strip()
    is_awesome_directory = "awesome" in repository_slug
    is_roadmap_or_guide = any(term in repository_slug for term in ("roadmap", "study-plan", "guide"))
    is_game_modding_project = "game" in primary and any(
        term in primary for term in ("modder", "modding", "mod almost", "mod pc")
    )
    prohibited_or_noisy = (
        "wifi jammer", "wi-fi jammer", "network jammer", "deauthentication jammer",
        "keylogger", "ransomware", "password harvester", "credential harvester",
        "download and execute", "game modder", "game modding", "mod pc games",
    )
    research_only_markers = (
        "based on various machine learning", "kddcup", "nsl-kdd", "unsw-nb15",
        "dataset for intrusion detection",
    )
    if (
        is_awesome_directory
        or is_roadmap_or_guide
        or is_game_modding_project
        or any(marker in primary for marker in resource_only_markers)
        or any(marker in primary for marker in prohibited_or_noisy)
        or any(marker in primary for marker in research_only_markers)
    ):
        return False

    rules = {
        "Recon & OSINT": (
            ("osint", "attack surface", "subdomain enumeration", "asset discovery",
             "reconnaissance", "recon tool", "dns enumeration", "domain discovery"),
            ("security", "domain", "subdomain", "asset", "recon", "intelligence", "internet"),
        ),
        "Network discovery & analysis": (
            ("network discovery", "network scanner", "packet capture", "packet analyzer",
             "network protocol analyzer", "network monitoring", "network analysis",
             "intrusion detection"),
            ("network", "packet", "traffic", "protocol", "security"),
        ),
        "Wireless & device security": (
            ("wireless security", "wifi security", "wireless assessment",
             "wireless auditing", "wifi auditing", "wireless penetration testing",
             "wifi penetration testing"),
            ("wireless", "wifi", "wi fi", "802.11"),
        ),
        "Web & API security": (
            ("web application security", "web app security", "web application scanner",
             "web app scanner", "web application", "web app", "api security",
             "dast", "intercepting proxy", "web vulnerability", "web proxy"),
            ("security", "vulnerabilit", "penetration", "scanner", "proxy",
             "dast", "application security", "api security"),
        ),
        "Penetration testing frameworks": (
            ("penetration testing", "penetration test", "pentest", "offensive security",
             "red team", "exploitation framework", "automated penetration"),
            ("security", "testing", "framework", "recon", "exploit", "assessment"),
        ),
        "Practice labs & sandboxes": (
            ("intentionally vulnerable", "deliberately vulnerable", "vulnerable web application",
             "vulnerable application", "penetration testing lab", "security lab",
             "ctf platform", "training platform"),
            ("lab", "training", "ctf", "practice", "web application", "kubernetes"),
        ),
        "Password & authentication auditing": (
            ("password auditing", "password audit", "password recovery",
             "password hash", "password cracking", "password strength",
             "hashcat", "john the ripper"),
            ("password", "hash", "authentication", "security", "audit", "recovery"),
        ),
        "Vulnerability assessment": (
            ("vulnerability scanner", "vulnerability scanning", "vulnerability assessment",
             "security scanner", "vulnerability detection", "misconfiguration scanner"),
            ("vulnerability", "security", "scanner", "network", "application", "template"),
        ),
        "Code & dependency security": (
            ("static application security testing", "static analysis", "sast",
             "secret scanning", "secrets detection", "dependency scanning",
             "software composition analysis", "supply chain security", "sbom",
             "code security"),
            ("security", "code", "dependency", "secret", "vulnerability", "supply chain", "software"),
        ),
        "Cloud & container security": (
            ("cloud security", "container security", "kubernetes security",
             "cloud misconfiguration", "container scanner", "image scanning",
             "infrastructure as code", "iac security"),
            ("cloud", "container", "kubernetes", "misconfiguration", "image", "iac"),
        ),
        "Digital forensics & reverse engineering": (
            ("digital forensics", "memory forensics", "reverse engineering",
             "decompiler", "binary analysis", "malware analysis", "incident response"),
            ("forensics", "binary", "memory", "malware", "reverse engineering",
             "decompilation", "disassembly"),
        ),
        "Threat detection & monitoring": (
            ("intrusion detection", "security monitoring", "siem", "xdr",
             "threat hunting", "endpoint detection", "network security monitoring",
             "detection rules", "security telemetry"),
            ("security", "threat", "intrusion", "network", "endpoint", "log", "detection"),
        ),
    }
    required, context = rules[category]
    has_purpose = any(term in primary for term in required)
    has_context = any(term in primary for term in context)

    # Static analysis alone is not enough; require explicit security/code context.
    if category == "Code & dependency security":
        return has_purpose and has_context
    if category == "Digital forensics & reverse engineering":
        return has_purpose and has_context
    return has_purpose and has_context


def agent_ecosystem():
    """Collect agent components from a few broad searches, then classify locally."""
    categories = [
        "Agent skills",
        "Agent frameworks",
        "Agent tools & integrations",
        "MCP servers & integrations",
        "Agent memory & retrieval",
        "Agent evaluation & observability",
    ]
    # Keep search API usage bounded. Each candidate is checked against every lane.
    searches = [
        "topic:ai-agents",
        "topic:agent-skills",
        "topic:mcp-server",
    ]
    by_url = {}
    for query in searches:
        for item in github_repos(query, "AI agent ecosystem", "stars", limit=100):
            matches = [
                category for category in categories
                if _agent_category_relevant(item, category)
            ]
            if not matches:
                continue
            item["agent_ecosystem"] = True
            item["agent_type"] = matches[0]
            item["agent_types"] = matches
            existing = by_url.get(item["url"])
            if existing:
                merged = sorted(set(existing.get("agent_types", [existing["agent_type"]])) | set(matches))
                existing["agent_types"] = merged
                continue
            by_url[item["url"]] = item
    return sorted(
        by_url.values(),
        key=lambda item: (item.get("stars", 0), item.get("score", -1), item.get("updated", "")),
        reverse=True,
    )


def security_maintenance(item, now=None):
    """Classify repository maintenance from its latest pushed date, not popularity."""
    if item.get("archived") or item.get("disabled"):
        return "Archived", None
    pushed = parse_datetime(item.get("pushed_at"))
    if not pushed:
        return "Unknown", None
    current_time = now or NOW
    days = max(0, (current_time - pushed).days)
    if days <= 90:
        return "Recently active", days
    if days <= 365:
        return "Low recent activity", days
    return "Stale (1y+)", days


def security_maintenance_rank(item):
    """Order active projects ahead of stale ones without removing any project."""
    status = item.get("maintenance_status", "Unknown")
    return {
        "Recently active": 0,
        "Low recent activity": 1,
        "Stale (1y+)": 2,
        "Unknown": 3,
        "Archived": 4,
    }.get(status, 3)


def security_tools():
    """Collect security projects from broad topic pools, then classify by purpose."""
    categories = [
        "Recon & OSINT",
        "Practice labs & sandboxes",
        "Password & authentication auditing",
        "Web & API security",
        "Penetration testing frameworks",
        "Network discovery & analysis",
        "Wireless & device security",
        "Cloud & container security",
        "Code & dependency security",
        "Digital forensics & reverse engineering",
        "Threat detection & monitoring",
        "Vulnerability assessment",
    ]
    # Six broad pools cover the security landscape while staying below GitHub's
    # search quota. Relevance checks, not topic membership, assign each lane.
    searches = [
        "topic:cybersecurity",
        "topic:osint",
        "topic:network-security",
        "topic:wireless-security",
        "topic:web-security",
        "topic:owasp",
        "topic:penetration-testing",
        "topic:password-cracking",
        "topic:devsecops",
        '"network discovery" in:name,description,readme',
        '"network protocol analyzer" in:name,description,readme',
        "topic:reverse-engineering",
        '"digital forensics" in:name,description,readme',
    ]
    by_url = {}
    for query in searches:
        for item in github_repos(query, "Security & Ethical Hacking", "stars", limit=100):
            matches = [
                category for category in categories
                if _security_category_relevant(item, category)
            ]
            if not matches:
                continue
            status, maintenance_days = security_maintenance(item)
            item["maintenance_status"] = status
            item["maintenance_days"] = maintenance_days
            item["security_ecosystem"] = True
            item["security_type"] = matches[0]
            item["security_types"] = matches
            existing = by_url.get(item["url"])
            if existing:
                merged = sorted(set(existing.get("security_types", [existing["security_type"]])) | set(matches))
                existing["security_types"] = merged
                continue
            by_url[item["url"]] = item
    # Cap each specialty so broad searches cannot flood the discovery feed.
    by_category = {}
    for item in by_url.values():
        by_category.setdefault(item["security_type"], []).append(item)
    selected = []
    for category_items in by_category.values():
        category_items.sort(
            key=lambda item: (
                security_maintenance_rank(item),
                -item.get("score", -1),
                -item.get("stars", 0),
                item.get("updated", ""),
            ),
        )
        selected.extend(category_items[:8])
    return sorted(
        selected,
        key=lambda item: (security_maintenance_rank(item), -item.get("score", -1), -item.get("stars", 0), item.get("updated", "")),
    )


SOURCES = [
    ("New AI projects (created in the last 30 days)", new_ai_repos),
    ("Emerging AI projects (1–500 stars, active in the last 30 days)", emerging_ai_repos),
    ("Established AI projects (1,000+ stars)", established_ai_repos),
    ("Recently active AI projects (updated in the last 30 days)", recently_active_ai_repos),
    ("Recently active watchlist (pushed in the last 7 days)", recently_active_watchlist),
    ("Hacker News discussions (last 7 days)", hacker_news),
    ("Hugging Face AI demos (task-tagged)", huggingface_spaces),
    ("AI agent ecosystem — skills, frameworks, tools and infrastructure", agent_ecosystem),
    ("Security & Ethical Hacking — tools for authorized testing, defense and research", security_tools),
]


def main():
    date = NOW.date().isoformat()
    sections = [
        f"# AI Tech Radar — {date}", "",
        f"> Automatically collected at {NOW.strftime('%H:%M UTC')}. These are discovery leads, not endorsements. Open the source before sharing or relying on a claim.",
        "",
        "> **Radar signal score (0–65)** combines recent activity (25), star adoption (20), fork activity (10), and repository completeness (10), with a 25-point penalty for archived or disabled repositories. The score is a sorting heuristic—not a quality, safety, or usefulness rating.",
        "",
    ]
    failures = []
    json_sections = []
    unique_items = {}

    for heading, source_collector in SOURCES:
        sections.extend([f"## {heading}", ""])
        if "Security & Ethical Hacking" in heading:
            sections.extend(["Use scanners and testing tools only on systems you own or have explicit permission to assess.", ""])
        category_items = []
        try:
            items = source_collector()
            for item in items:
                if not isinstance(item, dict) or not item.get("url") or not item.get("title"):
                    continue
                item["audience_evidence"] = build_audience_evidence(item)
                category_items.append(item)
                existing = unique_items.get(item["url"])
                if existing is None:
                    unique_items[item["url"]] = item
                else:
                    categories = existing.setdefault("categories", [existing.get("category")])
                    if item.get("category") and item.get("category") not in categories:
                        categories.append(item.get("category"))
                    if item.get("agent_ecosystem"):
                        existing["agent_ecosystem"] = True
                        existing.setdefault("agent_type", item.get("agent_type"))
                        merged_agent_types = list(dict.fromkeys([
                            *(existing.get("agent_types") or ([existing["agent_type"]] if existing.get("agent_type") else [])),
                            *(item.get("agent_types") or ([item["agent_type"]] if item.get("agent_type") else [])),
                        ]))
                        if merged_agent_types:
                            existing["agent_types"] = merged_agent_types
                    if item.get("security_ecosystem"):
                        existing["security_ecosystem"] = True
                        existing.setdefault("security_type", item.get("security_type"))
                        merged_security_types = list(dict.fromkeys([
                            *(existing.get("security_types") or ([existing["security_type"]] if existing.get("security_type") else [])),
                            *(item.get("security_types") or ([item["security_type"]] if item.get("security_type") else [])),
                        ]))
                        if merged_security_types:
                            existing["security_types"] = merged_security_types

            category_items.sort(
                key=lambda x: (
                    x.get("score") if x.get("score") is not None else -1,
                    safe_int(x.get("stars", x.get("points", x.get("likes", 0)))),
                ),
                reverse=True,
            )
            if category_items and category_items[0].get("ai_relevance_filter_summary"):
                summary = category_items[0]["ai_relevance_filter_summary"]
                reasons = "; ".join(
                    f"{reason} ({count})"
                    for reason, count in summary["rejection_reasons"].items()
                )
                sections.append(
                    f"_AI relevance filter: checked {summary['candidates_checked']} candidates; "
                    f"rejected {summary['rejected_candidates']}. {reasons}_"
                )
                sections.append("")
            if not category_items:
                sections.extend(["_No matching items found in this category._", ""])
            for item in category_items:
                sections.append(f"### [{item['title']}]({item['url']})")
                if item.get("score") is not None:
                    sections.append(f"*Signal score {item['score']}/65 · {item['meta']}*")
                    sections.append(item["description"])
                    if item.get("license") or item.get("topics"):
                        evidence = []
                        if item.get("license"):
                            evidence.append("license: " + str(item["license"]))
                        if item.get("topics"):
                            evidence.append("topics: " + ", ".join(item["topics"][:8]))
                        sections.append("Project details: " + " · ".join(evidence))
                    sections.append("Signals: " + " · ".join(item.get("signals", [])))
                else:
                    sections.append(f"*{item.get('meta', '')}*")
                    sections.append(item.get("description", ""))
                    if item.get("discussion_url"):
                        sections.append(f"[Hacker News discussion]({item['discussion_url']})")
                sections.append("")
        except Exception as exc:
            failures.append(f"{heading}: {type(exc).__name__}: {exc}")
            sections.extend([f"_Source unavailable in this run: {type(exc).__name__}._", ""])
        json_sections.append({
            "name": heading,
            "items": category_items,
            "filter_summary": (
                category_items[0].get("ai_relevance_filter_summary")
                if category_items else None
            ),
        })

    all_items = list(unique_items.values())
    duplicate_groups = find_duplicate_groups(all_items)
    total = len(all_items)

    ranked_repos = sorted(
        (item for item in all_items if item.get("score") is not None),
        key=lambda item: (item.get("score", -1), item.get("stars", 0), item.get("updated", "")),
        reverse=True,
    )

    # README enrichment adds a practical, maintainer-written explanation to
    # leading projects. It is source text, not an AI-generated product claim.
    # Limit lookups to control API usage; original descriptions remain as fallback.
    for item in ranked_repos[:30]:
        summary = github_readme_summary(item.get("title"))
        if summary:
            item["readme_summary"] = summary
        item["audience_evidence"] = build_audience_evidence(item)

    # Release history supports the personal watchlist update feed.
    # The daily workflow uses an authenticated GitHub token, so cover the
    # leading 30 repositories while keeping optional lookups bounded.
    for item in ranked_repos[:30]:
        item.update(github_latest_release(item.get("title")))
        item["audience_evidence"] = build_audience_evidence(item)

    if ranked_repos:
        sections.extend(["## Highest-scoring repository signals", ""])
        for rank, item in enumerate(ranked_repos[:10], start=1):
            sections.append(
                f"{rank}. [{item['title']}]({item['url']}) — "
                f"**{item['score']}/65** · {item.get('stars', 0):,} stars"
            )
        sections.append("")

    if duplicate_groups:
        sections.extend(["## Possible duplicate repositories — review before featuring", ""])
        sections.append("These projects were not removed. Similar names and descriptions are a signal for human review, not proof of copying or abuse.")
        sections.append("")
        for group in duplicate_groups:
            links = []
            for name in group["repositories"]:
                match = next((entry for entry in all_items if entry.get("title") == name), None)
                if match:
                    links.append(f"[{name}]({match['url']})")
            sections.append("- " + " · ".join(links))
        sections.append("")

    sections.extend([
        "---", "", f"**Collected:** {total} unique items · **Sources unavailable:** {len(failures)}", "",
        "## How to evaluate a discovery",
        "1. Developers: inspect the documentation, license, maintenance, and integration fit.",
        "2. Founders: investigate the underlying problem, alternatives, and evidence of demand.",
        "3. Creators: verify the original claims and test the tool before planning a tutorial or explainer.", "",
        "Sources: [GitHub Search API](https://docs.github.com/en/rest/search/search), [Hacker News Algolia API](https://hn.algolia.com/api), [Hugging Face Hub API](https://huggingface.co/docs/hub/api).", "",
    ])
    output = Path("reports")
    output.mkdir(exist_ok=True)
    report = "\n".join(sections)
    payload = {
        "date": date, "collected_at": NOW.isoformat(), "total": total,
        "sources_unavailable": failures, "score_max": 65, "top_discoveries": ranked_repos[:10], "score_note": "Signal score 0–65 combines activity (25), star adoption (20), fork activity (10), and repository completeness (10), less an archived/disabled penalty (25). It is a discovery sorting heuristic, not a quality, safety, or usefulness rating.",
        "audience_guidance": {
            "developers": "Check the license, maintenance dates, language, topics, open issues, documentation, dependencies, and integration fit before adopting.",
            "founders": "Treat stars and forks as community-attention signals, not proof of customers or market demand. Validate the user problem, alternatives, and willingness to pay independently.",
            "creators": "Open the original source, reproduce a real workflow, verify claims, and document limitations before planning a tutorial, demo, or explainer."
        },
        "sections": json_sections, "items": all_items,
        "duplicate_groups": duplicate_groups,
    }
    (output / f"{date}.md").write_text(report, encoding="utf-8")
    (output / "latest.md").write_text(report, encoding="utf-8")

    snapshots = output / "snapshots"
    snapshots.mkdir(exist_ok=True)
    snapshot_payload = {"schema_version": 1, **payload}
    serialized_payload = json.dumps(snapshot_payload, ensure_ascii=False, indent=2)
    (snapshots / f"{date}.json").write_text(serialized_payload, encoding="utf-8")
    (output / "latest.json").write_text(serialized_payload, encoding="utf-8")
    print(f"Created reports/{date}.md and reports/latest.json with {total} unique items.")
    if failures:
        print("Some sources failed:")
        print("\n".join(failures))


if __name__ == "__main__":
    main()
