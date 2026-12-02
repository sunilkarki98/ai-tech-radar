import unittest
from datetime import datetime, timezone
from unittest.mock import MagicMock, patch
from urllib.parse import parse_qs, urlsplit
from urllib.request import Request

from scripts.discover_tools import (
    PageMetadataParser,
    PublicRedirectHandler,
    _contains_phrase,
    discover_tools,
    has_useful_description,
    github_candidates,
    hacker_news_candidates,
    huggingface_space_candidates,
    is_public_host,
    is_tool_candidate,
    merge_candidates,
    normalize_url,
    select_product_name,
    tool_category,
)

UTC = timezone.utc
NOW = datetime(2026, 12, 2, 3, 0, tzinfo=UTC)


class DiscoveryNormalizationTests(unittest.TestCase):
    def test_normalize_url_removes_tracking_and_fragments(self):
        self.assertEqual(
            normalize_url("HTTPS://WWW.Example.com:443/products/router/?utm_source=hn#pricing"),
            "https://example.com/products/router",
        )

    def test_normalize_url_preserves_non_default_port(self):
        self.assertEqual(
            normalize_url("https://example.com:8443/tool"),
            "https://example.com:8443/tool",
        )

    def test_normalize_url_rejects_non_http_and_credentials(self):
        self.assertIsNone(normalize_url("javascript:alert(1)"))
        self.assertIsNone(normalize_url("https://user:secret@example.com/tool"))

    def test_private_and_local_hosts_are_not_fetchable(self):
        self.assertFalse(is_public_host("127.0.0.1"))
        self.assertFalse(is_public_host("localhost"))
        self.assertFalse(is_public_host("metadata.google.internal"))

    def test_html_metadata_parser_reads_title_description_and_canonical(self):
        parser = PageMetadataParser()
        parser.feed(
            '<html><head><title>Model Router</title>'
            '<meta property="og:description" content="Route model API requests.">'
            '<meta property="og:site_name" content="Example AI">'
            '<link rel="canonical" href="/products/router"></head></html>'
        )
        result = parser.result()
        self.assertEqual(result["page_title"], "Model Router")
        self.assertEqual(result["page_description"], "Route model API requests.")
        self.assertEqual(result["site_name"], "Example AI")
        self.assertEqual(result["canonical"], "/products/router")

    def test_phrase_matching_avoids_substring_false_positives(self):
        self.assertFalse(_contains_phrase("capital projects", "api"))
        self.assertTrue(_contains_phrase("an api gateway", "api"))

    @patch("scripts.discover_tools.is_public_host", return_value=False)
    def test_redirect_handler_rejects_private_destinations(self, mocked_public_host):
        handler = PublicRedirectHandler()
        request = Request("https://public.example/product")
        redirected = handler.redirect_request(
            request, MagicMock(), 302, "Found", {}, "https://127.0.0.1/admin"
        )
        self.assertIsNone(redirected)
        mocked_public_host.assert_called_once_with("127.0.0.1")

    @patch("scripts.discover_tools.is_public_host", return_value=True)
    def test_redirect_handler_rejects_https_downgrades(self, mocked_public_host):
        handler = PublicRedirectHandler()
        request = Request("https://public.example/product")
        redirected = handler.redirect_request(
            request, MagicMock(), 302, "Found", {}, "http://other.example/product"
        )
        self.assertIsNone(redirected)
        mocked_public_host.assert_not_called()

    def test_relevance_gate_rejects_lists_and_off_topic_mcp_wrappers(self):
        self.assertFalse(is_tool_candidate("Awesome AI tools", "A curated list of AI tools and APIs."))
        self.assertFalse(is_tool_candidate("Awesome Reverse-Engineered", "Search 17,000+ tools built by reverse engineering closed apps and games."))
        self.assertFalse(is_tool_candidate("All AI Provider List", "A list of AI and LLM providers, APIs, model endpoints and pricing."))
        self.assertFalse(is_tool_candidate("Free Proxy List", "Free proxy list with a keyless API and MCP server."))
        self.assertFalse(is_tool_candidate("Cambio Uruguay", "Uruguay exchange rates, rentals, used cars, public API and remote MCP server."))

    def test_relevance_gate_accepts_concrete_software_capabilities(self):
        self.assertTrue(is_tool_candidate("Model Gateway", "A model inference API and routing gateway."))

    def test_category_classifier_prioritizes_primary_capability(self):
        self.assertEqual(
            tool_category("Agent browser tool with MCP integration"),
            "Agent tools & integrations",
        )
        self.assertEqual(
            tool_category("Hosted model inference API"),
            "Model APIs & inference",
        )
        self.assertEqual(
            tool_category("Speech recognition toolkit with MCP serving"),
            "Speech & audio",
        )
        self.assertEqual(
            tool_category("Workflow automation platform"),
            "Automation & integrations",
        )

    def test_generic_page_chrome_does_not_replace_source_product_name(self):
        self.assertEqual(
            select_product_name(
                {"site_name": "GitHub", "page_title": "GitHub"},
                "Open LLM inference engine for AWS Trainium",
            ),
            "Open LLM inference engine for AWS Trainium",
        )
        self.assertEqual(
            select_product_name(
                {"site_name": "Example Product", "page_title": "Documentation"},
                "repo-name",
            ),
            "Example Product",
        )

    def test_link_only_page_descriptions_are_not_useful(self):
        self.assertFalse(
            has_useful_description("[](https://npm-compare.com/package) [](https://npmjs.com/package)")
        )
        self.assertFalse(
            has_useful_description(
                "[Read more about the complete API guide](https://example.com/api/docs) "
                "[Download the complete project and source](https://example.com/source)"
            )
        )
        self.assertTrue(
            has_useful_description("A coding assistant that edits code, runs tests, and manages tasks.")
        )


class SourceCollectorTests(unittest.TestCase):
    @patch("scripts.discover_tools.get_json")
    def test_github_collector_uses_broad_search_queries_and_preserves_repo_source(self, mocked_get_json):
        mocked_get_json.return_value = {
            "items": [{
                "full_name": "sample/model-router",
                "html_url": "https://github.com/sample/model-router",
                "homepage": "https://example.com/router",
                "description": "A model inference gateway with an OpenAI-compatible API.",
                "created_at": NOW.isoformat(),
                "updated_at": NOW.isoformat(),
                "pushed_at": NOW.isoformat(),
                "stargazers_count": 42,
                "forks_count": 7,
                "topics": ["llm", "inference"],
            }]
        }

        candidates, failures = github_candidates(now=NOW)

        self.assertEqual(failures, [])
        self.assertEqual(mocked_get_json.call_count, 5)
        self.assertEqual(len(candidates), 5)
        self.assertEqual(candidates[0]["source_url"], "https://github.com/sample/model-router")
        self.assertEqual(candidates[0]["repository_created_at"], NOW.isoformat())
        self.assertEqual(candidates[0]["url"], "https://example.com/router")
        self.assertTrue(candidates[0]["homepage_needs_verification"])
        query = parse_qs(urlsplit(mocked_get_json.call_args.args[0]).query)["q"][0]
        self.assertIn("pushed:>=2026-08-04", query)
        self.assertNotIn("sample/model-router", query)

    @patch("scripts.discover_tools.get_public_json")
    def test_hacker_news_collector_only_uses_show_hn_launches(self, mocked_get_json):
        mocked_get_json.return_value = {
            "hits": [{
                "title": "Show HN: Agent Browser Runtime",
                "url": "https://example.com/agent-browser",
                "objectID": "12345",
                "created_at": NOW.isoformat(),
                "points": 12,
                "num_comments": 4,
                "story_text": "An agent browser and tool-calling runtime.",
            }]
        }

        candidates, failures = hacker_news_candidates(now=NOW)

        self.assertEqual(failures, [])
        self.assertEqual(mocked_get_json.call_count, 5)
        self.assertEqual(len(candidates), 5)
        self.assertEqual(candidates[0]["name"], "Agent Browser Runtime")
        params = parse_qs(urlsplit(mocked_get_json.call_args.args[0]).query)
        self.assertEqual(params["tags"], ["show_hn"])
        self.assertIn("created_at_i>", params["numericFilters"][0])
        self.assertEqual(candidates[0]["source_url"], "https://news.ycombinator.com/item?id=12345")
        self.assertEqual(candidates[0]["published_at"], NOW.isoformat())

    @patch("scripts.discover_tools.get_public_json")
    def test_huggingface_spaces_require_real_capability_description(self, mocked_get_json):
        mocked_get_json.return_value = [{
            "id": "sample/speech-recognition-demo",
            "lastModified": NOW.isoformat(),
            "likes": 23,
            "disabled": False,
            "description": None,
            "cardData": {
                "title": "Speech Recognition Demo",
                "short_description": (
                    "A speech recognition demo that transcribes audio into searchable text "
                    "using an open source AI model."
                ),
            },
            "tags": ["automatic-speech-recognition", "audio"],
        }, {
            "id": "sample/empty-demo",
            "lastModified": NOW.isoformat(),
            "likes": 1,
            "disabled": False,
            "description": None,
            "cardData": {},
            "tags": ["agents"],
        }]

        candidates, failures = huggingface_space_candidates(now=NOW)

        self.assertEqual(failures, [])
        self.assertEqual(mocked_get_json.call_count, 6)
        self.assertEqual(len(candidates), 1)
        self.assertEqual(candidates[0]["name"], "Speech Recognition Demo")
        self.assertEqual(candidates[0]["source_type"], "huggingface")
        self.assertEqual(candidates[0]["published_at"], NOW.isoformat())
        self.assertEqual(candidates[0]["signals"]["likes"], 23)
        self.assertEqual(
            candidates[0]["url"],
            "https://huggingface.co/spaces/sample/speech-recognition-demo",
        )

    @patch("scripts.discover_tools.urlopen")
    def test_public_json_does_not_forward_github_authorization(self, mocked_urlopen):
        response = MagicMock()
        response.__enter__.return_value.read.return_value = b'{"hits": []}'
        mocked_urlopen.return_value = response

        from scripts.discover_tools import get_public_json
        result = get_public_json("https://hn.algolia.com/api/v1/search_by_date")

        self.assertEqual(result, {"hits": []})
        request = mocked_urlopen.call_args.args[0]
        self.assertNotIn("Authorization", request.headers)

    def test_merge_candidates_deduplicates_product_urls_and_keeps_both_sources(self):
        candidates = [
            {
                "name": "Model Router",
                "description": "A model inference API.",
                "url": "https://www.example.com/router?utm_source=github",
                "source_url": "https://github.com/sample/router",
                "source_type": "github",
                "repository_created_at": NOW.isoformat(),
                "signals": {"stars": 42},
            },
            {
                "name": "Show HN: Model Router",
                "description": "A model inference API and gateway product.",
                "url": "https://example.com/router#pricing",
                "source_url": "https://news.ycombinator.com/item?id=123",
                "source_type": "hacker_news",
                "published_at": NOW.isoformat(),
                "signals": {"points": 8, "comments": 3},
            },
        ]

        merged = merge_candidates(candidates)

        self.assertEqual(len(merged), 1)
        self.assertEqual(set(merged[0]["source_types"]), {"github", "hacker_news"})
        self.assertEqual(len(merged[0]["discovery_sources"]), 2)
        self.assertEqual(merged[0]["signals"]["stars"], 42)
        self.assertEqual(merged[0]["signals"]["points"], 8)
        self.assertIn("gateway", merged[0]["description"])
        self.assertEqual(merged[0]["discovery_sources"][0]["repository_created_at"], NOW.isoformat())
        self.assertEqual(merged[0]["discovery_sources"][1]["published_at"], NOW.isoformat())

    @patch("scripts.discover_tools.verify_product_page")
    @patch("scripts.discover_tools.huggingface_space_candidates")
    @patch("scripts.discover_tools.hacker_news_candidates")
    @patch("scripts.discover_tools.github_candidates")
    def test_discovery_verifies_and_merges_cross_source_candidates(
        self, mocked_github, mocked_hn, mocked_hf, mocked_verify
    ):
        mocked_github.return_value = ([
            {
                "name": "Model Router",
                "description": "A model inference gateway.",
                "url": "https://example.com/router",
                "source_url": "https://github.com/sample/router",
                "source_type": "github",
                "repository_created_at": NOW.isoformat(),
                "signals": {"stars": 42},
                "homepage_needs_verification": True,
            }
        ], [])
        mocked_hn.return_value = ([
            {
                "name": "Show HN: Model Router",
                "description": "A model inference API.",
                "url": "https://example.com/router",
                "source_url": "https://news.ycombinator.com/item?id=123",
                "source_type": "hacker_news",
                "published_at": NOW.isoformat(),
                "signals": {"points": 8},
            }
        ], [])
        mocked_hf.return_value = ([], [])
        mocked_verify.return_value = {
            "site_name": "Example Router",
            "page_title": "Model Router",
            "page_description": "A hosted model inference API and routing gateway.",
            "url": "https://example.com/router",
            "verified_at": NOW.isoformat(),
        }

        report = discover_tools(now=NOW)

        self.assertEqual(report["total"], 1)
        item = report["items"][0]
        self.assertEqual(item["name"], "Example Router")
        self.assertEqual(item["categories"], ["Model APIs & inference"])
        self.assertEqual(item["published_at"], NOW.isoformat())
        self.assertEqual(item["repository_created_at"], NOW.isoformat())
        self.assertNotIn("discovered_at", item)
        self.assertEqual(item["verification"]["status"], "verified")
        self.assertEqual(len(item["discovery_sources"]), 2)
        mocked_verify.assert_called_once_with("https://example.com/router")

    @patch("scripts.discover_tools.verify_product_page")
    @patch("scripts.discover_tools.huggingface_space_candidates")
    @patch("scripts.discover_tools.hacker_news_candidates")
    @patch("scripts.discover_tools.github_candidates")
    def test_unreachable_show_hn_product_is_not_published(
        self, mocked_github, mocked_hn, mocked_hf, mocked_verify
    ):
        mocked_github.return_value = ([], [])
        mocked_hn.return_value = ([
            {
                "name": "Show HN: Agent Tool",
                "description": "An agent tool integration.",
                "url": "https://example.com/agent-tool",
                "source_url": "https://news.ycombinator.com/item?id=456",
                "source_type": "hacker_news",
                "published_at": NOW.isoformat(),
                "signals": {"points": 2},
            }
        ], [])
        mocked_hf.return_value = ([], [])
        mocked_verify.return_value = None

        report = discover_tools(now=NOW)

        self.assertEqual(report["total"], 0)
        self.assertEqual(report["items"], [])


if __name__ == "__main__":
    unittest.main()
