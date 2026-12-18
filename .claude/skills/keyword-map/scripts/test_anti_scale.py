"""Tests for anti_scale.py. Run: python3 test_anti_scale.py"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "anti_scale.py"
JOB = "# jobs\n\n## job-1\nstatus: {}\ndate: 01/02/2026\nsource: job sheet\narea: Exampleville\n"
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

    def test_incomplete_or_repeated_jobs_do_not_count(self):
        f = self.d / "experience.md"
        good = f.read_text()
        for old, new in (("source: job sheet\n", ""), ("date: 01/02/2026\n", ""), ("01/02/2026", "31/12/9999"), ("01/02/2026", "1/2/2026")):
            with self.subTest(old=old, new=new):
                f.write_text(good.replace(old, new))
                self.assertEqual(self.go(), 1)
        f.write_text(good + good)
        self.assertEqual(self.go(), 2)
        f.write_bytes(b"\xff")
        self.assertEqual(self.go(), 2)

    def test_bad_draft_is_bad_input(self):
        for draft in ("absent.html", "site", ""):
            with self.subTest(draft):
                self.assertEqual(self.go("--draft", str(self.d / draft) if draft else "", "--site", str(self.d / "site")), 2)

    def test_draft_inside_the_site_is_not_compared_with_itself(self):
        new = self.d / "site/new.html"
        new.write_text("entirely different words written about another job here today")
        self.assertEqual(self.go("--draft", str(new), "--site", str(self.d / "site")), 0)
        (self.d / "site/old.html").unlink()
        self.assertEqual(self.go("--draft", str(new), "--site", str(self.d / "site")), 2)

    def test_hidden_or_menu_words_do_not_make_a_copy_unique(self):
        pad = " ".join(f"unique{i}" for i in range(100))
        for tag in ("script", "style", "template", "nav", "footer"):
            with self.subTest(tag):
                (self.d / "draft.html").write_text(f"<p>{TEXT}</p><{tag}>{pad}</{tag}>")
                self.assertEqual(self.draft(), 1)

    def test_page_with_no_text_is_not_a_comparison(self):
        (self.d / "draft.html").write_text("entirely different words written about another job here today")
        (self.d / "site/old.html").write_text("hi")
        self.assertEqual(self.draft(), 2)


if __name__ == "__main__":
    unittest.main()
