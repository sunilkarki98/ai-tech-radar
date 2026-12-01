import unittest
from datetime import datetime, timedelta, timezone

from scripts.collect import clean, parse_datetime, repo_signal_score, retry_delay, safe_int


UTC = timezone.utc
NOW = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)


class CollectorHelpersTests(unittest.TestCase):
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

    def test_clean_strips_markup_and_normalizes_whitespace(self):
        self.assertEqual(clean("<b>AI</b>   tool &amp; demo"), "AI tool & demo")

    def test_retry_delay_is_bounded(self):
        self.assertEqual(retry_delay(2, {"Retry-After": "999"}), 15.0)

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


if __name__ == "__main__":
    unittest.main()
