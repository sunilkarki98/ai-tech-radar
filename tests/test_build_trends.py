import json
import tempfile
import unittest
from pathlib import Path

from scripts.build_trends import build_trends, canonical_github_url, compare_window, write_trends


class HistoricalTrendsTests(unittest.TestCase):
    def write_snapshot(self, directory, date, items):
        (directory / f"{date}.json").write_text(
            json.dumps({"date": date, "items": items}),
            encoding="utf-8",
        )

    def test_builds_real_seven_day_change_and_waits_for_thirty_days(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            self.write_snapshot(directory, "2026-11-24", [{
                "title": "Owner/Project", "url": "https://github.com/Owner/Project",
                "stars": 100, "forks": 10,
            }])
            self.write_snapshot(directory, "2026-12-01", [{
                "title": "owner/project", "url": "https://github.com/owner/project/",
                "stars": 145, "forks": 16,
            }])

            report = build_trends(directory, generated_at="2026-12-01T12:00:00+00:00")
            self.assertEqual(report["coverage"]["snapshot_days"], 2)
            self.assertEqual(report["coverage"]["repositories_tracked"], 1)
            project = report["projects"][0]
            self.assertEqual(project["change_7d"]["stars"]["delta"], 45)
            self.assertEqual(project["change_7d"]["forks"]["delta"], 6)
            self.assertEqual(project["change_7d"]["from_date"], "2026-11-24")
            self.assertIsNone(project["change_30d"])

    def test_one_snapshot_does_not_create_a_fabricated_change(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            self.write_snapshot(directory, "2026-12-01", [{
                "title": "owner/project", "url": "https://github.com/owner/project",
                "stars": 145, "forks": 16,
            }])
            project = build_trends(directory)["projects"][0]
            self.assertEqual(len(project["observations"]), 1)
            self.assertIsNone(project["change_7d"])
            self.assertIsNone(project["change_30d"])

    def test_uses_latest_actual_baseline_at_least_seven_days_old(self):
        observations = [
            {"date": "2026-11-20", "stars": 10, "forks": 1},
            {"date": "2026-11-22", "stars": 15, "forks": 2},
            {"date": "2026-12-01", "stars": 25, "forks": 4},
        ]
        change = compare_window(observations, 7)
        self.assertEqual(change["from_date"], "2026-11-22")
        self.assertEqual(change["elapsed_days"], 9)
        self.assertEqual(change["stars"]["delta"], 10)

    def test_does_not_interpolate_missing_days(self):
        observations = [
            {"date": "2026-11-24", "stars": 100, "forks": 10},
            {"date": "2026-12-01", "stars": 145, "forks": 16},
        ]
        change = compare_window(observations, 7)
        self.assertEqual(change["elapsed_days"], 7)
        self.assertEqual(len(observations), 2)

    def test_excludes_hacker_news_hugging_face_and_non_repository_urls(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            self.write_snapshot(directory, "2026-12-01", [
                {"title": "HN post", "url": "https://news.ycombinator.com/item?id=1", "points": 90},
                {"title": "HF space", "url": "https://huggingface.co/spaces/owner/demo", "likes": 80},
                {"title": "GitHub profile", "url": "https://github.com/owner", "stars": 300},
            ])
            report = build_trends(directory)
            self.assertEqual(report["projects"], [])
            self.assertEqual(report["coverage"]["repositories_tracked"], 0)

    def test_normalizes_repository_urls(self):
        self.assertEqual(
            canonical_github_url("https://github.com/Owner/Repo.git/"),
            "https://github.com/owner/repo",
        )
        self.assertIsNone(canonical_github_url("https://github.com/owner"))
        self.assertIsNone(canonical_github_url("https://example.com/owner/repo"))

    def test_preserves_negative_changes_and_missing_metric_values(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            self.write_snapshot(directory, "2026-11-24", [{
                "title": "owner/project", "url": "https://github.com/owner/project",
                "stars": 100, "forks": None,
            }])
            self.write_snapshot(directory, "2026-12-01", [{
                "title": "owner/project", "url": "https://github.com/owner/project",
                "stars": 90, "forks": 14,
            }])
            change = build_trends(directory)["projects"][0]["change_7d"]
            self.assertEqual(change["stars"]["delta"], -10)
            self.assertIsNone(change["forks"])

    def test_writes_a_valid_json_document(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            snapshots = directory / "snapshots"
            snapshots.mkdir()
            self.write_snapshot(snapshots, "2026-12-01", [])
            output = directory / "reports" / "trends.json"
            write_trends(snapshots, output, generated_at="2026-12-01T12:00:00+00:00")
            self.assertTrue(output.exists())
            self.assertEqual(json.loads(output.read_text())["coverage"]["snapshot_days"], 1)


if __name__ == "__main__":
    unittest.main()
