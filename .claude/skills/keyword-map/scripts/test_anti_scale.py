"""Tests for anti_scale.py. Run: python3 test_anti_scale.py"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "anti_scale.py"
JOB = "# jobs\n\n## job-1\nstatus: {}\ndate: 01/02/2026\narea: Exampleville\n"
TEXT = "one two three four five six seven eight nine ten"


class AntiScale(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.d = Path(t.name)
        (self.d / "site").mkdir()
        (self.d / "site/old.html").write_text(TEXT)
        (self.d / "draft.html").write_text(TEXT)
        self.job("verified")

    def job(self, status):
        (self.d / "experience.md").write_text(JOB.format(status))

    def go(self, *extra, area="Exampleville"):
        return subprocess.run([sys.executable, str(SCRIPT), "--experience", str(self.d / "experience.md"), "--area", area, *extra],
                              capture_output=True, text=True).returncode

    def draft(self, *extra):
        return self.go("--draft", str(self.d / "draft.html"), "--site", str(self.d / "site"), *extra)

    def test_needs_a_verified_job_in_the_area(self):
        self.assertEqual(self.go(), 0)
        self.assertEqual(self.go(area="exampleville"), 0)
        for other in ("Otherton", "e", "Example"):
            with self.subTest(other):
                self.assertEqual(self.go(area=other), 1)
        self.job("unverified")
        self.assertEqual(self.go(), 1)

    def test_copied_page_fails_and_own_text_passes(self):
        self.assertEqual(self.draft(), 1)
        (self.d / "draft.html").write_text("entirely different words written about another job here today")
        self.assertEqual(self.draft(), 0)

    def test_threshold_cannot_switch_the_test_off(self):
        for v in ("-1", "0", "1.5", "nan"):
            with self.subTest(v):
                self.assertEqual(self.draft("--min-unique", v), 2)


if __name__ == "__main__":
    unittest.main()
