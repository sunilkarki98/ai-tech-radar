#!/usr/bin/env python3
"""Discover verifiable AI/developer tools from public launch and repository signals.

This collector creates reports/tools.json from source APIs. It never contains a
maintained product list: every record must arrive from a live public source.
"""
from datetime import datetime, timedelta, timezone
from html.parser import HTMLParser
import ipaddress
import json
from pathlib import Path
import re
import socket
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener, urlopen

if __package__:
    from .collect import clean, get_json, safe_int
else:
    # Direct execution (python scripts/discover_tools.py) puts scripts/ on sys.path.
    from collect import clean, get_json, safe_int

UTC = timezone.utc
USER_AGENT = "ai-tech-radar-tool-discovery/1.0"
PAGE_TIMEOUT = 8
MAX_PAGE_BYTES = 750_000
MAX_CANDIDATES = 100
MAX_PAGE_VERIFICATIONS = 35

GITHUB_QUERIES = (
    "topic:ai-tools",
    "topic:llm-inference",
    "topic:mcp-server",
    "topic:ai-agent",
    '"OpenAI-compatible" in:description',
)
HACKER_NEWS_QUERIES = ("AI", "LLM", "agent", "inference", "MCP")

TOOL_EVIDENCE_TERMS = (
    "agent", "mcp", "llm", "inference", "ai api", "sdk", "automation",
    "workflow", "browser automation", "browser use", "image generation",
    "video generation", "voice generation", "speech recognition",
    "speech synthesis", "embedding", "vector search", "observability",
    "monitoring", "hosting", "deployment", "gateway", "router",
    "developer tool", "developer platform", "tool calling",
    "text to speech", "transcription", "fine-tuning", "fine tuning",
    "generative ai", "model serving", "model api",
)
EXCLUSION_TERMS = (
    "job board", "job listing", "internship", "hiring", "resume template",
    "wallpaper", "course", "tutorial", "awesome list", "curated list",
    "roadmap", "newsletter", "podcast",
)
BLOCKED_HOSTS = {
    "news.ycombinator.com", "twitter.com", "x.com", "reddit.com",
    "youtube.com", "youtu.be", "linkedin.com", "facebook.com",
    "instagram.com", "discord.com", "t.me",
}


class PageMetadataParser(HTMLParser):
    """Read only basic, source-published metadata from a product landing page."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.title_parts = []
        self.in_title = False
        self.meta = {}
        self.canonical = None

    def handle_starttag(self, tag, attrs):
        attributes = {key.casefold(): value for key, value in attrs if key}
        if tag.casefold() == "title":
            self.in_title = True
        elif tag.casefold() == "meta":
            key = (attributes.get("property") or attributes.get("name") or "").casefold()
            value = attributes.get("content")
            if key and value:
                self.meta.setdefault(key, clean(value, 500))
        elif tag.casefold() == "link":
            rel = (attributes.get("rel") or "").casefold().split()
            href = attributes.get("href")
            if "canonical" in rel and href:
                self.canonical = href

    def handle_endtag(self, tag):
        if tag.casefold() == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title and data.strip():
            self.title_parts.append(data.strip())

    def result(self):
        title = clean(" ".join(self.title_parts), 180)
        description = (
            self.meta.get("og:description")
            or self.meta.get("description")
            or self.meta.get("twitter:description")
        )
        site_name = self.meta.get("og:site_name")
        return {
            "page_title": title or None,
            "page_description": description,
            "site_name": site_name,
            "canonical": self.canonical,
        }


def normalize_url(value):
    """Return a stable HTTP(S) URL without tracking parameters or fragments."""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = urlsplit(value.strip())
        if parsed.scheme.casefold() not in {"http", "https"} or not parsed.hostname:
            return None
        if parsed.username or parsed.password:
            return None
        host = parsed.hostname.casefold().rstrip(".")
        if host.startswith("www."):
            host = host[4:]
        port = parsed.port
        default_port = 80 if parsed.scheme.casefold() == "http" else 443
        netloc = host if port in (None, default_port) else f"{host}:{port}"
        path = re.sub(r"/{2,}", "/", parsed.path or "/")
        if path != "/":
            path = path.rstrip("/")
        return urlunsplit((parsed.scheme.casefold(), netloc, path, "", ""))
    except (TypeError, ValueError):
        return None


def is_public_host(hostname):
    """Reject private/local destinations before fetching source-submitted URLs."""
    if not hostname or hostname.casefold() in BLOCKED_HOSTS:
        return False
    if hostname.casefold().endswith((".localhost", ".local", ".internal")):
        return False
    try:
        addresses = {ipaddress.ip_address(hostname)}
    except ValueError:
        try:
            addresses = {
                ipaddress.ip_address(result[4][0])
                for result in socket.getaddrinfo(hostname, None, type=socket.SOCK_STREAM)
            }
        except (OSError, ValueError):
            return False
    return bool(addresses) and all(address.is_global for address in addresses)


class PublicRedirectHandler(HTTPRedirectHandler):
    """Reject redirects to private hosts and HTTPS downgrade destinations."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        destination = urljoin(req.full_url, newurl)
        parsed = urlsplit(destination)
        original = urlsplit(req.full_url)
        if parsed.scheme.casefold() not in {"http", "https"}:
            return None
        if original.scheme.casefold() == "https" and parsed.scheme.casefold() != "https":
            return None
        if parsed.username or parsed.password or not is_public_host(parsed.hostname):
            return None
        return super().redirect_request(req, fp, code, msg, headers, destination)


def verify_product_page(url):
    """Fetch a bounded public HTML page and return its published metadata."""
    normalized = normalize_url(url)
    if not normalized:
        return None
    parsed_url = urlsplit(normalized)
    if not is_public_host(parsed_url.hostname):
        return None

    request = Request(
        normalized,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml;q=0.9",
        },
    )
    try:
        opener = build_opener(PublicRedirectHandler())
        with opener.open(request, timeout=PAGE_TIMEOUT) as response:
            status = response.getcode()
            content_type = response.headers.get("Content-Type", "").casefold()
            if status < 200 or status >= 300:
                return None
            if content_type and "html" not in content_type:
                return None
            raw = response.read(MAX_PAGE_BYTES + 1)
            if len(raw) > MAX_PAGE_BYTES:
                return None
            document = raw.decode("utf-8", errors="replace")
            parser = PageMetadataParser()
            parser.feed(document)
            metadata = parser.result()
            final_url = normalize_url(response.geturl())
            canonical = normalize_url(urljoin(response.geturl(), metadata.get("canonical") or ""))
            if canonical and final_url:
                canonical_host = urlsplit(canonical).hostname
                final_host = urlsplit(final_url).hostname
                if canonical_host != final_host:
                    canonical = None
            metadata["url"] = canonical or final_url or normalized
            metadata["verified_at"] = datetime.now(UTC).isoformat()
            return metadata
    except (HTTPError, URLError, TimeoutError, OSError, ValueError):
        return None


def tool_category(text):
    """Classify a candidate from explicit capability language in source metadata."""
    value = str(text or "").casefold()
    if any(term in value for term in (
        "agent", "mcp", "tool calling", "function calling", "browser use",
    )):
        return "Agent tools & integrations"
    if any(term in value for term in (
        "inference", "model serving", "model api", "llm api", "gateway",
        "router", "embedding", "vector search",
    )):
        return "Model APIs & inference"
    if any(term in value for term in (
        "image generation", "video generation", "text to speech",
        "speech generation", "voice generation", "generative media",
    )):
        return "Generative media"
    if any(term in value for term in (
        "workflow", "automation", "integration platform",
    )):
        return "Automation & integrations"
    return "Developer tools & infrastructure"


def _contains_phrase(text, phrase):
    """Match complete words/phrases so terms like 'api' do not match 'capital'."""
    pattern = rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])"
    return re.search(pattern, text) is not None


def is_tool_candidate(name, description):
    """Require concrete software capability evidence and reject resource lists."""
    text = f"{name or ''} {description or ''}".casefold()
    if any(_contains_phrase(text, term) for term in EXCLUSION_TERMS):
        return False
    return any(_contains_phrase(text, term) for term in TOOL_EVIDENCE_TERMS)


def get_public_json(url):
    """Fetch a public JSON API without forwarding GitHub credentials to third parties."""
    request = Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urlopen(request, timeout=20) as response:
        return json.loads(response.read().decode("utf-8"))


def github_candidates(now=None):
    """Collect repositories from broad capability-based searches, not named products."""
    current = now or datetime.now(UTC)
    since = (current - timedelta(days=120)).date().isoformat()
    candidates = []
    failures = []

    for query in GITHUB_QUERIES:
        params = urlencode({
            "q": f"{query} pushed:>={since} stars:>=2",
            "sort": "updated",
            "order": "desc",
            "per_page": 25,
        })
        url = "https://api.github.com/search/repositories?" + params
        try:
            data = get_json(url)
            if not isinstance(data, dict) or not isinstance(data.get("items"), list):
                raise ValueError("GitHub Search API returned an unexpected response.")
            for repo in data["items"]:
                if not isinstance(repo, dict):
                    continue
                full_name = repo.get("full_name")
                repo_url = normalize_url(repo.get("html_url"))
                if not full_name or not repo_url:
                    continue
                description = clean(repo.get("description"), 500)
                if not is_tool_candidate(full_name, description):
                    continue
                homepage = normalize_url(repo.get("homepage"))
                candidates.append({
                    "name": clean(full_name.rsplit("/", 1)[-1].replace("-", " ").replace("_", " "), 100),
                    "description": description,
                    "url": homepage or repo_url,
                    "source_url": repo_url,
                    "source_type": "github",
                    "discovered_at": repo.get("created_at") or repo.get("updated_at"),
                    "signals": {
                        "stars": safe_int(repo.get("stargazers_count")),
                        "forks": safe_int(repo.get("forks_count")),
                        "updated_at": repo.get("pushed_at") or repo.get("updated_at"),
                        "topics": [
                            clean(topic, 60)
                            for topic in (repo.get("topics") or [])
                            if isinstance(topic, str)
                        ][:12],
                    },
                    "homepage_needs_verification": bool(homepage),
                    "repository_name": full_name,
                })
        except Exception as exc:
            failures.append(f"GitHub search ({query}): {type(exc).__name__}: {exc}")

    return candidates, failures


def hacker_news_candidates(now=None):
    """Collect recent Show HN launches with AI/developer capability signals."""
    current = now or datetime.now(UTC)
    cutoff = int((current - timedelta(days=90)).timestamp())
    candidates = []
    failures = []

    for query in HACKER_NEWS_QUERIES:
        params = urlencode({
            "query": query,
            "tags": "show_hn",
            "numericFilters": f"created_at_i>{cutoff}",
            "hitsPerPage": 40,
        })
        url = "https://hn.algolia.com/api/v1/search_by_date?" + params
        try:
            data = get_public_json(url)
            if not isinstance(data, dict) or not isinstance(data.get("hits"), list):
                raise ValueError("Hacker News Algolia API returned an unexpected response.")
            for story in data["hits"]:
                if not isinstance(story, dict) or not story.get("title") or not story.get("url"):
                    continue
                name = re.sub(r"^show hn:\s*", "", clean(story["title"], 180), flags=re.IGNORECASE)
                candidates.append({
                    "name": name,
                    "description": clean(story.get("story_text") or name, 500),
                    "url": normalize_url(story.get("url")),
                    "source_url": (
                        f"https://news.ycombinator.com/item?id={story['objectID']}"
                        if story.get("objectID") else None
                    ),
                    "source_type": "hacker_news",
                    "discovered_at": story.get("created_at"),
                    "signals": {
                        "points": safe_int(story.get("points")),
                        "comments": safe_int(story.get("num_comments")),
                    },
                })
        except Exception as exc:
            failures.append(f"Hacker News Show HN ({query}): {type(exc).__name__}: {exc}")

    return candidates, failures


def merge_candidates(candidates):
    """Merge repeated source mentions by canonical product URL."""
    merged = {}
    for candidate in candidates:
        url = normalize_url(candidate.get("url"))
        if not url:
            continue
        current = merged.get(url)
        source = {
            "type": candidate.get("source_type"),
            "url": candidate.get("source_url"),
            "discovered_at": candidate.get("discovered_at"),
        }
        if current is None:
            current = {
                "name": candidate.get("name"),
                "description": candidate.get("description"),
                "url": url,
                "source_urls": [],
                "discovery_sources": [],
                "source_types": [],
                "signals": {},
                "categories": [],
            }
            merged[url] = current
        source_type = candidate.get("source_type")
        if source_type and source_type not in current["source_types"]:
            current["source_types"].append(source_type)
        if source not in current["discovery_sources"]:
            current["discovery_sources"].append(source)
        if candidate.get("source_url") and candidate["source_url"] not in current["source_urls"]:
            current["source_urls"].append(candidate["source_url"])
        for key, value in (candidate.get("signals") or {}).items():
            if key in {"stars", "forks", "points", "comments"}:
                current["signals"][key] = max(safe_int(current["signals"].get(key)), safe_int(value))
            elif value and key not in current["signals"]:
                current["signals"][key] = value
        description = candidate.get("description") or ""
        if len(description) > len(current.get("description") or ""):
            current["description"] = description
        if candidate.get("homepage_needs_verification"):
            current["homepage_needs_verification"] = True
        if candidate.get("repository_name"):
            current["repository_names"] = sorted(set(
                current.get("repository_names", []) + [candidate["repository_name"]]
            ))
    return list(merged.values())


def discover_tools(now=None):
    """Run automated source collection, page verification, deduplication and ranking."""
    current = now or datetime.now(UTC)
    github, github_failures = github_candidates(current)
    hacker_news, hn_failures = hacker_news_candidates(current)
    failures = github_failures + hn_failures

    combined = merge_candidates(github + hacker_news)
    combined.sort(
        key=lambda item: (
            safe_int((item.get("signals") or {}).get("points"))
            + 3 * safe_int((item.get("signals") or {}).get("comments"))
            + safe_int((item.get("signals") or {}).get("stars")),
            item.get("discovered_at") or "",
        ),
        reverse=True,
    )
    combined = combined[:MAX_CANDIDATES]

    verified = []
    page_checks = 0
    for candidate in combined:
        page = None
        source_types = candidate.get("source_types", [])
        is_github = "github" in source_types
        is_hacker_news = "hacker_news" in source_types
        homepage_needs_verification = bool(candidate.get("homepage_needs_verification"))
        if (is_hacker_news or homepage_needs_verification) and page_checks < MAX_PAGE_VERIFICATIONS:
            page_checks += 1
            page = verify_product_page(candidate.get("url"))

        if is_hacker_news and page is None and not is_github:
            continue

        name = candidate.get("name") or "Unnamed tool"
        description = candidate.get("description") or ""
        if page:
            name = page.get("site_name") or page.get("page_title") or name
            description = page.get("page_description") or description
            final_url = page.get("url") or candidate["url"]
            verification_method = "public_product_page_http"
            verified_at = page.get("verified_at")
        elif is_github:
            github_sources = [
                source_url for source_url in candidate.get("source_urls", [])
                if "github.com/" in source_url
            ]
            final_url = github_sources[0] if homepage_needs_verification and github_sources else candidate["url"]
            verification_method = "github_repository_api"
            verified_at = current.isoformat()
        else:
            continue

        if not is_tool_candidate(name, description):
            # Keep the relevance decision grounded in the original launch/repository too.
            if not is_tool_candidate(candidate.get("name"), candidate.get("description")):
                continue

        categories = [tool_category(f"{name} {description}")]
        discovered_dates = [
            source.get("discovered_at")
            for source in candidate.get("discovery_sources", [])
            if source.get("discovered_at")
        ]
        published = max(discovered_dates) if discovered_dates else None
        verified.append({
            "name": clean(name, 120),
            "description": clean(description, 500),
            "url": final_url,
            "categories": categories,
            "discovered_at": published,
            "discovery_sources": candidate.get("discovery_sources", []),
            "source_urls": candidate.get("source_urls", []),
            "signals": candidate.get("signals", {}),
            "verification": {
                "status": "verified",
                "method": verification_method,
                "verified_at": verified_at,
            },
        })

    # Final URL dedupe also collapses redirects and canonical links.
    by_url = {}
    for item in verified:
        key = normalize_url(item.get("url"))
        if not key:
            continue
        existing = by_url.get(key)
        if existing is None:
            by_url[key] = item
            continue
        merged_sources = list(existing["discovery_sources"])
        seen_sources = {
            (source.get("type"), source.get("url"), source.get("discovered_at"))
            for source in merged_sources
        }
        for source in item["discovery_sources"]:
            key = (source.get("type"), source.get("url"), source.get("discovered_at"))
            if key not in seen_sources:
                merged_sources.append(source)
                seen_sources.add(key)
        existing["discovery_sources"] = merged_sources
        existing["source_urls"] = sorted(set(existing["source_urls"] + item["source_urls"]))

    items = list(by_url.values())
    items.sort(
        key=lambda item: (
            safe_int(item.get("signals", {}).get("points"))
            + 3 * safe_int(item.get("signals", {}).get("comments"))
            + safe_int(item.get("signals", {}).get("stars")),
            item.get("discovered_at") or "",
        ),
        reverse=True,
    )
    return {
        "schema_version": 1,
        "generated_at": current.isoformat(),
        "total": len(items),
        "sources": [
            {"name": "GitHub Repository Search API", "status": "available" if not github_failures else "partial"},
            {"name": "Hacker News Algolia Show HN", "status": "available" if not hn_failures else "partial"},
        ],
        "sources_unavailable": failures,
        "verification_note": (
            "Verified means the candidate was returned by a public source API and, "
            "for Show HN submissions, its public product page was reachable. "
            "It is not an endorsement or a security audit."
        ),
        "items": items,
    }


def main():
    report = discover_tools()
    output = Path("reports")
    output.mkdir(exist_ok=True)
    path = output / "tools.json"
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Created {path} with {report['total']} verified tool candidates.")
    if report["sources_unavailable"]:
        print("Some discovery queries were unavailable:")
        print("\n".join(report["sources_unavailable"]))


if __name__ == "__main__":
    main()
