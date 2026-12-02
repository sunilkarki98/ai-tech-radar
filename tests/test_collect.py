import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import MagicMock, patch
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from scripts.collect import (
    build_audience_evidence,
    agent_ecosystem,
    security_tools,
    clean,
    get_json,
    github_latest_release,
    github_repos,
    huggingface_spaces,
    emerging_ai_repos,
    extract_readme_summary,
    parse_datetime,
    repo_signal_score,
    retry_delay,
    safe_int,
)


UTC = timezone.utc
NOW = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)


class CollectorHelpersTests(unittest.TestCase):

    @patch("scripts.collect.github_repos")
    def test_agent_ecosystem_classifies_broad_candidates_and_deduplicates(self, mocked_repos):
        def repo(name, description, topics=None):
            return {
                "title": f"owner/{name}", "url": f"https://github.com/owner/{name}",
                "category": "AI agent ecosystem", "description": description, "score": 10,
                "updated": "2026-12-01", "stars": 10, "topics": topics or [],
            }

        mocked_repos.side_effect = [
            [
                repo("skill-library", "Reusable skills for AI agents and coding assistants."),
                repo("framework", "A framework for building and orchestrating autonomous agents."),
                repo("browser-toolkit", "Browser use and tool calling for LLM agents."),
                repo("filesystem-mcp-server", "A server implementing the Model Context Protocol."),
                repo("memory-kit", "Long-term memory and retrieval for LLM agents."),
                repo("agent-evals", "Evaluation and tracing for LLM agents."),
                repo("internships", "A list of internships and new graduate jobs."),
            ],
            [repo("memory-kit", "Long-term memory and retrieval for LLM agents.")],
            [repo("filesystem-mcp-server", "A server implementing the Model Context Protocol.")],
        ]
        results = agent_ecosystem()
        self.assertEqual(len(results), 6)
        self.assertEqual(mocked_repos.call_count, 3)
        queried_categories = [call.args[0] for call in mocked_repos.call_args_list]
        self.assertIn("topic:agent-skills", queried_categories)
        self.assertEqual({item["agent_type"] for item in results}, {
            "Agent skills", "Agent frameworks", "Agent tools & integrations",
            "MCP servers & integrations", "Agent memory & retrieval",
            "Agent evaluation & observability",
        })
        self.assertFalse(any(item["url"].endswith("/internships") for item in results))
        self.assertTrue(all(item["agent_ecosystem"] for item in results))
        memory = next(item for item in results if item["url"].endswith("/memory-kit"))
        self.assertEqual(memory["agent_types"], ["Agent memory & retrieval"])

    def test_agent_category_validation_rejects_keyword_false_positives(self):
        from scripts.collect import _agent_category_relevant

        irrelevant = [
            ("Agent evaluation & observability", {"title": "jobs/internships", "description": "Internship and new graduate job listings.", "topics": ["jobs"]}),
            ("Agent frameworks", {"title": "tools/free-proxy-list", "description": "A list of public HTTP proxies.", "topics": ["proxy"]}),
            ("Agent tools & integrations", {"title": "health/dashboard", "description": "A personal health dashboard.", "topics": ["health"]}),
            ("Agent memory & retrieval", {"title": "stranger-test", "description": "Security testing for agent memory isolation, IDOR and cross-tenant authorization.", "topics": ["agent-memory", "security-testing"]}),
            ("Agent skills", {"title": "morluto/rea", "description": "Reverse engineer anything with agents, from app behavior down to native binaries.", "topics": ["agent-skills"]}),
            ("MCP servers & integrations", {"title": "n8n-io/n8n", "description": "Fair-code workflow automation platform with native AI capabilities and 400+ integrations.", "topics": ["mcp-server"]}),
            ("Agent memory & retrieval", {"title": "pingcap/tidb", "description": "Database built for agentic workloads with transactions, analytics and vector search.", "topics": ["agent-memory"]}),
            ("Agent frameworks", {"title": "microsoft/ai-agents-for-beginners", "description": "18 lessons to get started building AI agents.", "topics": ["ai-agents"]}),
        ]
        for category, item in irrelevant:
            with self.subTest(category=category, title=item["title"]):
                self.assertFalse(_agent_category_relevant(item, category))

    def test_agent_category_validation_accepts_real_component_descriptions(self):
        from scripts.collect import _agent_category_relevant

        valid = [
            ("Agent skills", {"title": "agent-skills", "description": "Reusable skills for Claude and other AI agents.", "topics": []}),
            ("Agent skills", {"title": "workflow-library", "description": "Reusable skill definitions for engineering workflows.", "topics": ["agent-skills", "claude-code"]}),
            ("Agent frameworks", {"title": "langgraph", "description": "Build stateful, multi-agent applications with an orchestration framework.", "topics": []}),
            ("Agent tools & integrations", {"title": "browser-toolkit", "description": "Browser use and tool calling for LLM agents.", "topics": []}),
            ("MCP servers & integrations", {"title": "filesystem-mcp-server", "description": "A server implementing the Model Context Protocol.", "topics": []}),
            ("Agent memory & retrieval", {"title": "memory-kit", "description": "Long-term memory and retrieval for LLM agents.", "topics": []}),
            ("Agent evaluation & observability", {"title": "agent-evals", "description": "Evaluation, tracing and observability for AI agents.", "topics": []}),
        ]
        for category, item in valid:
            with self.subTest(category=category, title=item["title"]):
                self.assertTrue(_agent_category_relevant(item, category))

    @patch("scripts.collect.github_repos")
    def test_security_tools_classifies_broad_candidates_and_deduplicates(self, mocked_repos):
        from scripts.collect import _security_category_relevant

        categories = [
            ("Recon & OSINT", "osint-kit", "Open-source intelligence tooling for domain and asset discovery."),
            ("Network discovery & analysis", "netwatch", "A network protocol analyzer and packet capture utility."),
            ("Wireless & device security", "wifi-audit", "A WiFi security auditing suite for wireless networks."),
            ("Web & API security", "web-audit", "An open-source web application security scanner for HTTP apps."),
            ("Penetration testing frameworks", "pentest-framework", "An automated penetration testing framework for authorized security assessments."),
            ("Practice labs & sandboxes", "vulnerable-lab", "An intentionally vulnerable web application for CTF practice and security training."),
            ("Password & authentication auditing", "hashcat", "Advanced password recovery utility for security auditing."),
            ("Vulnerability assessment", "vuln-scan", "A vulnerability scanner for network and application assets."),
            ("Code & dependency security", "code-audit", "Static application security testing and secret scanning for code."),
            ("Cloud & container security", "cloud-guard", "Cloud security posture and Kubernetes misconfiguration scanner."),
            ("Digital forensics & reverse engineering", "forensics", "Digital forensics and memory analysis for incident response."),
            ("Threat detection & monitoring", "sentinel", "An open-source SIEM for security monitoring and threat detection."),
        ]
        def repo(name, description):
            return {
                "title": f"owner/{name}", "url": f"https://github.com/owner/{name}",
                "category": "Security & Ethical Hacking", "description": description, "score": 20,
                "updated": "2026-12-01", "stars": 100, "topics": [],
            }

        mocked_repos.side_effect = [
            [repo(name, description) for _, name, description in categories],
            [], [], [], [], [], [], [], [], [], [], [], [],
        ]
        results = security_tools()
        self.assertEqual(len(results), 12)
        self.assertEqual(mocked_repos.call_count, 13)
        self.assertEqual({item["security_type"] for item in results}, {category for category, _, _ in categories})
        self.assertTrue(all(item["security_ecosystem"] for item in results))

        false_positive = {
            "title": "internship-list",
            "description": "A list of security internships and graduate roles.",
            "topics": ["cybersecurity"],
        }
        self.assertFalse(_security_category_relevant(false_positive, "Vulnerability assessment"))
        self.assertFalse(_security_category_relevant({
            "title": "awesome-osint-list",
            "description": "A comprehensive list of OSINT tools and resources.",
            "topics": ["osint"],
        }, "Recon & OSINT"))
        self.assertFalse(_security_category_relevant({
            "title": "The-Art-of-Hacking/h4cker",
            "description": "A collection of learning resources, tutorials and tools.",
            "topics": ["cybersecurity"],
        }, "Recon & OSINT"))
        self.assertFalse(_security_category_relevant({
            "title": "oyi77/wifi-jammer",
            "description": "Advanced WiFi security testing tool with deauthentication attack functions.",
            "topics": ["wireless-security"],
        }, "Wireless & device security"))
        self.assertFalse(_security_category_relevant({
            "title": "dmdhrumilmistry/pyhtools",
            "description": "A Python hacking library with keylogger, ransomware, credential harvester and network jammer modules.",
            "topics": ["cybersecurity"],
        }, "Network discovery & analysis"))
        self.assertFalse(_security_category_relevant({
            "title": "rehan-remade/universal-modder",
            "description": "Point Claude at any game. Tools that mod almost any PC game with reverse engineering.",
            "topics": ["reverse-engineering"],
        }, "Digital forensics & reverse engineering"))

        representative_tools = [
            ("Wireless & device security", {"title": "aircrack-ng", "description": "WiFi security auditing suite.", "topics": []}),
            ("Web & API security", {"title": "zaproxy", "description": "An integrated penetration testing tool for finding vulnerabilities in web applications.", "topics": []}),
            ("Penetration testing frameworks", {"title": "metasploit-framework", "description": "A penetration testing framework for offensive security assessments.", "topics": []}),
            ("Password & authentication auditing", {"title": "hashcat", "description": "Advanced password recovery utility for security auditing.", "topics": []}),
            ("Network discovery & analysis", {"title": "nmap", "description": "A utility for network discovery and security auditing.", "topics": []}),
            ("Digital forensics & reverse engineering", {"title": "ghidra", "description": "A software reverse engineering framework with disassembly and decompilation.", "topics": []}),
        ]
        for category, item in representative_tools:
            with self.subTest(category=category, title=item["title"]):
                self.assertTrue(_security_category_relevant(item, category))

    def test_parse_datetime_normalizes_z_timestamp(self):
        parsed = parse_datetime("2026-12-01T10:30:00Z")
        self.assertEqual(parsed, datetime(2026, 12, 1, 10, 30, tzinfo=UTC))

    def test_parse_datetime_returns_none_for_invalid_input(self):
        self.assertIsNone(parse_datetime(None))
        self.assertIsNone(parse_datetime("not-a-date"))

    def test_safe_int_handles_bad_values_and_negative_values(self):
        self.assertEqual(safe_int("42"), 42)
        self.assertEqual(safe_int("-3"), 0)
        self.assertEqual(safe_int("unknown"), 0)
        self.assertEqual(safe_int(None), 0)

    def test_audience_evidence_uses_source_fields_without_claiming_demand(self):
        evidence = build_audience_evidence({
            "url": "https://github.com/example/tool",
            "description": "A tool that helps developers automate repetitive work.",
            "language": "Python",
            "license": "MIT",
            "stars": 120,
            "forks": 30,
            "topics": ["automation", "agents"],
            "updated": "2026-12-01",
            "homepage": "https://example.com",
        })
        self.assertTrue(any("Python" in value for value in evidence["developers"]))
        self.assertTrue(any("120 stars" in value for value in evidence["founders"]))
        self.assertTrue(any("do not establish customer demand" in value for value in evidence["founders"]))
        self.assertTrue(any("Primary source:" in value for value in evidence["creators"]))

    def test_release_evidence_is_added_without_claiming_quality_or_demand(self):
        evidence = build_audience_evidence({
            "url": "https://github.com/example/tool",
            "title": "example/tool",
            "description": "A useful tool for building agents.",
            "language": "Python",
            "license": "MIT",
            "latest_release_tag": "v1.2.0",
            "latest_release_published_at": "2026-11-30T10:00:00Z",
            "latest_release_url": "https://github.com/example/tool/releases/tag/v1.2.0",
        })
        self.assertTrue(any("v1.2.0" in value for value in evidence["developers"]))
        self.assertTrue(any("Latest recorded release" in value for value in evidence["founders"]))
        self.assertTrue(any("Latest release to inspect" in value for value in evidence["creators"]))

    def test_no_published_release_is_not_treated_as_no_tags(self):
        evidence = build_audience_evidence({
            "url": "https://github.com/example/tool",
            "release_lookup_status": "no_published_release",
        })
        self.assertTrue(any("tags may still exist" in value for value in evidence["developers"]))

    def test_clean_strips_markup_and_normalizes_whitespace(self):
        self.assertEqual(clean("<b>AI</b>   tool &amp; demo"), "AI tool & demo")


    def test_readme_summary_extracts_useful_prose_and_ignores_badges(self):
        markdown = """# Example tool

[![Build](https://example.com/badge.svg)](https://example.com)

Example Tool helps teams turn customer support conversations into searchable knowledge.
It connects a shared inbox to a searchable workspace and keeps answers linked to their source.

## Installation

```bash
pip install example-tool
```
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertIn("customer support conversations", summary)
        self.assertIn("searchable workspace", summary)
        self.assertNotIn("badge.svg", summary)
        self.assertNotIn("pip install", summary)

    def test_readme_summary_returns_none_when_readme_has_no_real_overview(self):
        self.assertIsNone(extract_readme_summary("# Project\n\nComing soon."))

    def test_readme_summary_skips_badges_and_navigation_before_the_overview(self):
        markdown = """# WebsiteBench

[![Project Page](https://example.com/page.svg)](https://example.com)
[![Leaderboard](https://example.com/leaderboard.svg)](https://example.com/leaderboard)

Paper · Quickstart · Tasks · Run in the cloud · Docs · PyPI · Citation

WebsiteBench evaluates whether browser-using AI agents can reconstruct real websites.
It provides benchmark tasks, a reproducible evaluation workflow and a public leaderboard.
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertIn("browser-using AI agents", summary)
        self.assertNotIn("Leaderboard", summary)
        self.assertNotIn("Quickstart", summary)

    def test_readme_summary_skips_release_notes_and_uses_the_project_overview(self):
        markdown = """# Local model server

New since launch: release notes, changelog and package updates.

Run language models locally on ordinary CPUs without a GPU. The server exposes an
OpenAI-compatible API so existing applications can connect to it.
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertIn("ordinary CPUs", summary)
        self.assertNotIn("release notes", summary)

    def test_readme_summary_ignores_language_switcher_and_uses_project_description(self):
        markdown = """# rea

English · 简体中文 · 繁體中文 · 日本語 · 한국어 · Türkçe · Русский · Tiếng Việt

See a feature you like. Understand how it works, down to the binary level.

## About

Reverse engineer applications with AI agents, from visible behavior down to native binaries.
The project helps inspect how software works and trace behavior to lower-level components.
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertIn("Reverse engineer applications", summary)
        self.assertNotIn("简体中文", summary)
        self.assertNotIn("See a feature you like", summary)

    def test_readme_summary_falls_back_past_product_marketing_prompts(self):
        markdown = """# REA

See a feature in an app that you want in your own product? Ask your agent to investigate it with REA.

REA helps reverse engineer applications with agents, from app behavior down to native binaries.
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertIn("reverse engineer applications", summary.lower())
        self.assertNotIn("See a feature", summary)
        self.assertNotIn("Ask your agent", summary)

    def test_readme_summary_keeps_product_sentence_and_drops_community_navigation(self):
        markdown = """# REA

One MCP for reverse engineering across binaries, applications, and runtime behavior.
Join the Reverse Engineering Community Discord · Q&A · Show and Tell Follow REA on X @reatools · Releases · Showcases
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertTrue(summary.startswith("One MCP for reverse engineering"))
        self.assertNotIn("Join the Reverse Engineering Community", summary)
        self.assertNotIn("Show and Tell", summary)
        self.assertNotIn("Releases", summary)

    def test_readme_summary_is_compact_and_ends_at_a_sentence_boundary(self):
        markdown = """# Project

OpenClaw is an open-source AI assistant that runs on your own computer and connects to the
messaging channels you already use. It supports multiple devices, local models and plugins.
It also includes many additional configuration options and integration details that are
documented in the full README for users who want to explore them.
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertLessEqual(len(summary), 280)
        self.assertTrue(summary.endswith("."))
        self.assertIn("OpenClaw is an open-source AI assistant", summary)

    def test_readme_summary_truncates_a_long_single_sentence_at_a_word_boundary(self):
        sentence = "A platform " + " ".join(["helps teams automate useful work"] * 30)
        markdown = f"""# Project

{sentence}
"""
        summary = extract_readme_summary(markdown)
        self.assertIsNotNone(summary)
        self.assertLessEqual(len(summary), 280)
        self.assertTrue(summary.endswith("…"))
        self.assertFalse(summary[-2].isspace())

    def test_retry_delay_is_bounded(self):
        self.assertEqual(retry_delay(2, {"Retry-After": "999"}), 15.0)

    @patch("scripts.collect.time.sleep")
    @patch("scripts.collect.urlopen")
    def test_get_json_retries_temporary_network_error(self, mocked_urlopen, _sleep):
        response = MagicMock()
        response.__enter__.return_value = response
        response.read.return_value = b'{"ok": true}'
        mocked_urlopen.side_effect = [URLError("temporary network issue"), response]

        self.assertEqual(get_json("https://example.invalid/data"), {"ok": True})
        self.assertEqual(mocked_urlopen.call_count, 2)

    def test_score_rewards_recent_activity_and_is_bounded(self):
        recent = {
            "pushed_at": (NOW - timedelta(hours=2)).isoformat(),
            "stargazers_count": 100,
            "forks_count": 20,
            "license": {"spdx_id": "MIT"},
            "topics": ["ai"],
            "description": "A useful project description that is long enough.",
        }
        score, signals, breakdown = repo_signal_score(recent, now=NOW)
        self.assertGreaterEqual(score, 0)
        self.assertLessEqual(score, 65)
        self.assertEqual(breakdown["activity"], 25)
        self.assertEqual(sum(v for k, v in breakdown.items() if k != "penalty"), score)
        self.assertTrue(any("activity: 25/25" in signal for signal in signals))

    def test_score_drops_when_repository_is_archived(self):
        active = {
            "pushed_at": NOW.isoformat(),
            "stargazers_count": 100,
            "forks_count": 10,
            "license": {"spdx_id": "MIT"},
            "topics": ["ai"],
            "description": "A useful project description that is long enough.",
        }
        archived = {**active, "archived": True}
        active_score, _, _ = repo_signal_score(active, now=NOW)
        archived_score, _, archived_breakdown = repo_signal_score(archived, now=NOW)
        self.assertEqual(archived_breakdown["penalty"], 25)
        self.assertEqual(archived_score, max(0, active_score - 25))

    def test_missing_timestamp_does_not_crash(self):
        score, _, breakdown = repo_signal_score({"stargazers_count": 0}, now=NOW)
        self.assertEqual(breakdown["activity"], 0)
        self.assertGreaterEqual(score, 0)

    @patch("scripts.collect.get_json")
    def test_github_repo_exposes_decision_relevant_evidence(self, mocked_get_json):
        mocked_get_json.return_value = {
            "items": [{
                "full_name": "example/useful-tool",
                "html_url": "https://github.com/example/useful-tool",
                "description": "A useful project description long enough for metadata.",
                "created_at": NOW.isoformat(),
                "pushed_at": NOW.isoformat(),
                "stargazers_count": 120,
                "forks_count": 25,
                "language": "Python",
                "license": {"spdx_id": "MIT", "name": "MIT License"},
                "topics": ["ai", "automation"],
                "archived": False,
                "disabled": False,
                "open_issues_count": 7,
                "homepage": "https://example.com",
                "default_branch": "main",
            }]
        }

        result = github_repos("topic:ai", "Test category")[0]
        self.assertEqual(result["license"], "MIT")
        self.assertEqual(result["topics"], ["ai", "automation"])
        self.assertEqual(result["open_issues_count"], 7)
        self.assertEqual(result["homepage"], "https://example.com")
        self.assertFalse(result["archived"])
        self.assertEqual(result["default_branch"], "main")

    def test_ai_repo_relevance_requires_a_concrete_capability_not_just_topic(self):
        from scripts.collect import ai_repo_relevance

        irrelevant = {
            "full_name": "example/ai-wallpaper",
            "description": "A collection of desktop wallpapers for AI enthusiasts.",
            "topics": ["ai"],
        }
        relevant, evidence = ai_repo_relevance(irrelevant)
        self.assertFalse(relevant)
        self.assertEqual(evidence, [])

    def test_ai_repo_relevance_accepts_low_star_technical_projects(self):
        from scripts.collect import ai_repo_relevance

        small_project = {
            "full_name": "example/local-inference",
            "description": "Run quantized language models locally with CPU inference.",
            "topics": ["ai", "llm"],
            "stargazers_count": 1,
        }
        relevant, evidence = ai_repo_relevance(small_project)
        self.assertTrue(relevant)
        self.assertIn("inference", evidence)

    def test_ai_repo_relevance_rejects_job_listings(self):
        from scripts.collect import ai_repo_relevance

        listing = {
            "full_name": "example/ai-internships",
            "description": "AI internships and job listings for machine learning engineers.",
            "topics": ["ai", "machine-learning"],
        }
        self.assertFalse(ai_repo_relevance(listing)[0])

    @patch("scripts.collect.get_json")
    def test_ai_relevance_filter_fetches_more_candidates_and_keeps_relevant_results(self, mocked_get_json):
        mocked_get_json.return_value = {"items": [
            {
                "full_name": "example/ai-wallpapers",
                "html_url": "https://github.com/example/ai-wallpapers",
                "description": "Wallpapers for AI enthusiasts.",
                "topics": ["ai"],
            },
            {
                "full_name": "example/tiny-llm",
                "html_url": "https://github.com/example/tiny-llm",
                "description": "A tiny local language model inference runtime.",
                "topics": ["ai", "llm"],
                "stargazers_count": 2,
                "forks_count": 0,
                "pushed_at": NOW.isoformat(),
            },
        ]}
        result = github_repos("topic:ai", "Test", limit=1, require_ai_relevance=True)
        query = parse_qs(urlsplit(mocked_get_json.call_args.args[0]).query)
        self.assertEqual(query["per_page"], ["3"])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["title"], "example/tiny-llm")
        self.assertIn("inference", result[0]["ai_relevance_evidence"])
        summary = result[0]["ai_relevance_filter_summary"]
        self.assertEqual(summary["candidates_checked"], 2)
        self.assertEqual(summary["rejected_candidates"], 1)
        self.assertIn("No concrete AI capability found", next(iter(summary["rejection_reasons"])))

    @patch("scripts.collect.get_json")
    def test_emerging_ai_query_includes_small_repositories(self, mocked_get_json):
        mocked_get_json.return_value = {"items": []}
        emerging_ai_repos()
        query = parse_qs(urlsplit(mocked_get_json.call_args.args[0]).query)
        self.assertIn("stars:1..500", query["q"][0])
        self.assertIn("pushed:>=", query["q"][0])

    @patch("scripts.collect.get_json")
    def test_latest_release_fetch_returns_published_release_fields(self, mocked_get_json):
        mocked_get_json.return_value = {
            "tag_name": "v2.1.0",
            "published_at": "2026-11-30T10:00:00Z",
            "html_url": "https://github.com/example/tool/releases/tag/v2.1.0",
            "prerelease": False,
        }
        result = github_latest_release("example/tool")
        self.assertEqual(result["release_lookup_status"], "found")
        self.assertEqual(result["latest_release_tag"], "v2.1.0")
        self.assertEqual(result["latest_release_published_at"], "2026-11-30T10:00:00Z")
        self.assertIsInstance(result["latest_release_age_days"], int)

    @patch("scripts.collect.get_json")
    def test_latest_release_404_is_reported_as_no_published_release(self, mocked_get_json):
        from urllib.error import HTTPError
        mocked_get_json.side_effect = HTTPError(
            "https://api.github.com/repos/example/tool/releases/latest", 404, "Not Found", {}, None
        )
        result = github_latest_release("example/tool")
        self.assertEqual(result["release_lookup_status"], "no_published_release")

    @patch("scripts.collect.get_json")
    def test_huggingface_spaces_uses_relevant_task_tag_filters(self, mocked_get_json):
        now = datetime.now(UTC)
        mocked_get_json.return_value = [{
            "id": "demo/recent-space",
            "lastModified": (now - timedelta(days=1)).isoformat(),
            "likes": 12,
            "sdk": "gradio",
            "tags": ["text-generation", "agents"],
            "cardData": {"short_description": "A language model demo.", "license": "apache-2.0"},
            "disabled": False,
        }]

        result = huggingface_spaces()
        queries = [parse_qs(urlsplit(call.args[0]).query) for call in mocked_get_json.call_args_list]
        self.assertEqual(len(queries), 7)
        self.assertEqual({query["filter"][0] for query in queries}, {
            "text-generation", "image-generation", "automatic-speech-recognition",
            "text-to-speech", "text-to-video", "image-to-video",
            "visual-question-answering",
        })
        self.assertTrue(all(query["sort"] == ["lastModified"] for query in queries))
        self.assertEqual(result[0]["sdk"], "gradio")
        self.assertEqual(result[0]["tags"], ["text-generation", "agents"])
        self.assertEqual(result[0]["license"], "apache-2.0")
        self.assertEqual(result[0]["description"], "A language model demo.")



    @patch("scripts.collect.get_json")
    def test_huggingface_spaces_excludes_mcp_only_and_keeps_concrete_ai_demos(self, mocked_get_json):
        now = datetime.now(UTC)
        mocked_get_json.return_value = [
            {
                "id": "copytop/hyperliquid-trading-mcp",
                "lastModified": (now - timedelta(days=1)).isoformat(),
                "likes": 30,
                "tags": ["mcp", "crypto", "trading"],
                "cardData": {"short_description": "MCP server for Hyperliquid trading."},
                "disabled": False,
            },
            {
                "id": "espnet/spoken-dialogue",
                "lastModified": (now - timedelta(days=2)).isoformat(),
                "likes": 10,
                "tags": ["automatic-speech-recognition", "text-to-speech", "agents"],
                "cardData": {"short_description": "Speech recognition and synthesis demo."},
                "disabled": False,
            },
            {
                "id": "demo/video-generation",
                "lastModified": (now - timedelta(days=3)).isoformat(),
                "likes": 8,
                "tags": ["text-to-video"],
                "cardData": {"short_description": "Generate short videos from text prompts."},
                "disabled": False,
            },
            {
                "id": "demo/image-generation",
                "lastModified": (now - timedelta(days=4)).isoformat(),
                "likes": 5,
                "tags": ["image-generation"],
                "cardData": {"short_description": "Generate images from text prompts."},
                "disabled": False,
            },
        ]

        results = huggingface_spaces()
        ids = {item["title"] for item in results}
        self.assertNotIn("copytop/hyperliquid-trading-mcp", ids)
        self.assertIn("espnet/spoken-dialogue", ids)
        self.assertIn("demo/video-generation", ids)
        self.assertIn("demo/image-generation", ids)

    def test_ai_relevance_explains_recruitment_false_positives(self):
        from scripts.collect import ai_repo_relevance_decision

        listing = {
            "full_name": "example/New-Grad-Data-Science-Jobs-2027",
            "description": "2027 entry-level data science and machine learning jobs.",
            "topics": ["ai", "machine-learning", "data-science"],
        }
        relevant, evidence, reason = ai_repo_relevance_decision(listing)
        self.assertFalse(relevant)
        self.assertEqual(evidence, [])
        self.assertIn("Recruitment", reason)

    def test_ai_relevance_explains_missing_capability(self):
        from scripts.collect import ai_repo_relevance_decision

        irrelevant = {
            "full_name": "example/ai-community",
            "description": "A community website for people interested in technology.",
            "topics": ["ai"],
        }
        relevant, evidence, reason = ai_repo_relevance_decision(irrelevant)
        self.assertFalse(relevant)
        self.assertEqual(evidence, [])
        self.assertIn("No concrete AI capability", reason)

    def test_duplicate_review_flags_near_identical_repositories_without_removing_them(self):
        from scripts.collect import find_duplicate_groups

        description = (
            "A chain region scanner that finds proxy configurations for Google AI Studio "
            "and Gemini across Windows macOS Linux and Android platforms."
        )
        first = {"title": "owner/Gemini-Config-Checker", "description": description, "url": "https://github.com/owner/Gemini-Config-Checker"}
        second = {"title": "another-owner/Gemini-Config-Checker-", "description": description, "url": "https://github.com/another-owner/Gemini-Config-Checker-"}
        unrelated = {"title": "owner/local-llm-runtime", "description": "A local inference runtime for quantized language models on CPU devices.", "url": "https://github.com/owner/local-llm-runtime"}

        groups = find_duplicate_groups([first, second, unrelated])
        self.assertEqual(len(groups), 1)
        self.assertEqual(len(groups[0]["repositories"]), 2)
        self.assertIn("duplicate_review", first)
        self.assertIn("duplicate_review", second)
        self.assertNotIn("duplicate_review", unrelated)
        self.assertEqual(len([first, second, unrelated]), 3)

    def test_duplicate_review_does_not_flag_same_name_with_different_purpose(self):
        from scripts.collect import find_duplicate_groups

        first = {
            "title": "owner/agent-toolkit",
            "description": "A toolkit for building and evaluating autonomous AI agents with reproducible benchmarks.",
        }
        second = {
            "title": "other/agent-toolkit",
            "description": "A collection of reusable browser automation utilities for frontend testing and QA workflows.",
        }
        self.assertEqual(find_duplicate_groups([first, second]), [])
        self.assertNotIn("duplicate_review", first)
        self.assertNotIn("duplicate_review", second)

    def test_duplicate_review_keeps_forks_visible_for_human_review(self):
        from scripts.collect import find_duplicate_groups

        description = (
            "A local language model inference server with OpenAI-compatible endpoints "
            "for running quantized models on ordinary CPU hardware."
        )
        original = {"title": "owner/local-llm-server", "description": description, "is_fork": False}
        fork = {"title": "contributor/local-llm-server", "description": description, "is_fork": True}
        groups = find_duplicate_groups([original, fork])
        self.assertEqual(len(groups), 1)
        self.assertIn("duplicate_review", fork)
        self.assertIn("duplicate_review", original)



    def test_security_maintenance_status_uses_push_date_and_archive_flag(self):
        from scripts.collect import security_maintenance

        now = datetime(2026, 12, 2, tzinfo=UTC)
        cases = [
            ({"pushed_at": "2026-11-30T00:00:00Z"}, ("Recently active", 2)),
            ({"pushed_at": "2026-06-01T00:00:00Z"}, ("Low recent activity", 184)),
            ({"pushed_at": "2025-01-01T00:00:00Z"}, ("Stale (1y+)", 700)),
            ({"pushed_at": None}, ("Unknown", None)),
            ({"pushed_at": "2026-12-01T00:00:00Z", "archived": True}, ("Archived", None)),
            ({"pushed_at": "2026-12-01T00:00:00Z", "disabled": True}, ("Archived", None)),
        ]
        for item, expected in cases:
            with self.subTest(item=item):
                self.assertEqual(security_maintenance(item, now=now), expected)

    def test_security_maintenance_rank_prioritizes_freshness_without_deleting_items(self):
        from scripts.collect import security_maintenance_rank

        items = [
            {"title": "owner/old", "maintenance_status": "Stale (1y+)", "score": 65},
            {"title": "owner/active", "maintenance_status": "Recently active", "score": 10},
            {"title": "owner/archived", "maintenance_status": "Archived", "score": 65},
            {"title": "owner/unknown", "maintenance_status": "Unknown", "score": 20},
        ]
        ordered = sorted(items, key=lambda item: (security_maintenance_rank(item), -item["score"]))
        self.assertEqual([item["title"] for item in ordered], [
            "owner/active", "owner/old", "owner/unknown", "owner/archived",
        ])
        self.assertEqual(len(items), 4)


if __name__ == "__main__":
    unittest.main()
