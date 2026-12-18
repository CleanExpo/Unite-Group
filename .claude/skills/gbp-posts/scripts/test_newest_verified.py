"""Tests for newest_verified.py. Run: python3 test_newest_verified.py"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "newest_verified.py"
JOBS = """# jobs

## old
status: verified
source: job sheet
date: 01/02/2025
area: A

## new
status: verified
source: job sheet
date: 01/02/2026
area: B

## rumour
status: unverified
source: job sheet
date: 01/03/2026
area: C
"""


class Newest(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.f = Path(t.name) / "experience.md"
        self.f.write_text(JOBS)

    def go(self, *extra):
        r = subprocess.run([sys.executable, str(SCRIPT), str(self.f), *extra], capture_output=True, text=True)
        return r.returncode, [x.split(" | ")[0] for x in r.stdout.splitlines()]

    def test_newest_first_and_verified_only(self):
        self.assertEqual(self.go(), (0, ["new", "old"]))
        self.assertEqual(self.go("--limit", "1"), (0, ["new"]))

    def test_nothing_verified_is_not_a_pass(self):
        self.f.write_text("# jobs\n\nNo records yet.\n")
        self.assertEqual(self.go(), (1, []))

    def test_limit_must_be_at_least_one(self):
        for v in ("0", "-1"):
            with self.subTest(v):
                self.assertEqual(self.go("--limit", v), (2, []))

    def test_incomplete_and_future_jobs_are_left_out(self):
        self.f.write_text(JOBS + "\n## future\nstatus: verified\nsource: x\ndate: 31/12/9999\narea: D\n"
                                 "\n## bare\nstatus: verified\ndate: 01/03/2026\n")
        self.assertEqual(self.go(), (0, ["new", "old"]))

    def test_bad_input_is_not_reported_as_no_jobs(self):
        self.f.write_text(JOBS + JOBS)
        self.assertEqual(self.go(), (2, []))
        self.f.write_bytes(b"\xff")
        self.assertEqual(self.go(), (2, []))
        self.f.unlink()
        self.assertEqual(self.go(), (2, []))


if __name__ == "__main__":
    unittest.main()
